// Design Drift Inspector — shared deterministic engine (CLI + browser). No I/O, no dependencies.
export const VERSION = '0.1.0';
export const MAX_FILE_CHARS = 2_000_000;
export const MAX_FINDINGS = 5000;

export const RULES = {
  DD001: { name: 'hardcoded-matches-token', severity: 'warning' },
  DD002: { name: 'off-system-color', severity: 'error' },
  DD003: { name: 'undefined-token-reference', severity: 'error' },
  DD004: { name: 'off-scale-font-size', severity: 'warning' },
  DD005: { name: 'off-scale-font-weight', severity: 'warning' },
  DD006: { name: 'off-scale-spacing', severity: 'warning' },
  DD007: { name: 'off-system-radius', severity: 'warning' },
  DD008: { name: 'unsupported-syntax', severity: 'info' },
};
export const SEVERITIES = ['error', 'warning', 'info'];

export class DriftError extends Error {
  constructor(message) { super(message); this.name = 'DriftError'; }
}

const GROUPS = {
  colors: { prefix: 'color', rule: 'DD002', label: 'color' },
  fontSizes: { prefix: 'font-size', rule: 'DD004', label: 'font size' },
  fontWeights: { prefix: 'font-weight', rule: 'DD005', label: 'font weight' },
  spacing: { prefix: 'space', rule: 'DD006', label: 'spacing' },
  radii: { prefix: 'radius', rule: 'DD007', label: 'border radius' },
};

const clean = (s, n = 80) => String(s).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim().slice(0, n);

// ---------- value normalisation ----------
export function normColor(v) {
  const s = String(v).trim().toLowerCase();
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    if (h.length === 8 && h.endsWith('ff')) h = h.slice(0, 6);
    return '#' + h;
  }
  m = /^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*(?:[,/]\s*(\d*\.?\d+)(%?))?\s*\)$/.exec(s);
  if (!m) return null;
  const ch = [m[1], m[2], m[3]].map(Number);
  if (ch.some((n) => n > 255)) return null;
  let hex = '#' + ch.map((n) => n.toString(16).padStart(2, '0')).join('');
  if (m[4] !== undefined) {
    let a = parseFloat(m[4]); if (m[5]) a /= 100;
    if (a < 0 || a > 1) return null;
    if (a < 1) hex += Math.round(a * 255).toString(16).padStart(2, '0');
  }
  return hex;
}
export function normLength(v) {
  const m = /^(-?\d*\.?\d+)(px|rem)?$/.exec(String(v).trim().toLowerCase());
  if (!m) return null;
  const n = parseFloat(m[1]);
  if (!m[2] && n !== 0) return null;
  return m[2] === 'rem' ? n * 16 : n;
}
export function normWeight(v) {
  const s = String(v).trim().toLowerCase();
  if (s === 'normal') return 400;
  if (s === 'bold') return 700;
  return /^[1-9]\d{2}$/.test(s) && +s <= 900 ? +s : null;
}
const NORM = { colors: normColor, fontSizes: normLength, fontWeights: normWeight, spacing: normLength, radii: normLength };

// ---------- tokens ----------
export function compileTokens(input) {
  let t = input;
  if (typeof t === 'string') {
    try { t = JSON.parse(t); } catch (e) { throw new DriftError('Tokens are not valid JSON: ' + clean(e.message)); }
  }
  if (!t || typeof t !== 'object' || Array.isArray(t)) throw new DriftError('Tokens must be a JSON object.');
  const groups = {}; const vars = new Map(); let count = 0;
  for (const [g, def] of Object.entries(GROUPS)) {
    if (t[g] === undefined) continue;
    if (!t[g] || typeof t[g] !== 'object' || Array.isArray(t[g])) throw new DriftError(`tokens.${g} must be an object of name → value.`);
    groups[g] = [];
    for (const name of Object.keys(t[g]).sort()) {
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(name)) throw new DriftError(`tokens.${g}: invalid token name "${clean(name, 40)}".`);
      const raw = t[g][name];
      if (typeof raw !== 'string' && typeof raw !== 'number') throw new DriftError(`tokens.${g}.${name} must be a string or number.`);
      const norm = NORM[g](raw);
      if (norm === null) throw new DriftError(`tokens.${g}.${name} has an unsupported value "${clean(raw, 40)}".`);
      const variable = `--${def.prefix}-${name}`;
      groups[g].push({ name, raw: String(raw), norm, variable });
      vars.set(variable, g); count++;
    }
  }
  if (!count) throw new DriftError('Tokens must define at least one of: ' + Object.keys(GROUPS).join(', ') + '.');
  const extra = t.variables ?? [];
  if (!Array.isArray(extra) || extra.some((x) => typeof x !== 'string' || !/^--[\w-]{1,60}$/.test(x))) throw new DriftError('tokens.variables must be an array of "--custom-property" names.');
  return { groups, vars, extra: new Set(extra) };
}

// ---------- comment stripping (keeps offsets and newlines) ----------
export function stripComments(text, kind) {
  const out = text.split(''); const n = text.length; let i = 0; let q = null;
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== '\n') out[k] = ' '; };
  while (i < n) {
    const c = text[i], d = text[i + 1];
    if (q) {
      if (c === '\\' && q !== '`') { i += 2; continue; }
      if (c === q) q = null;
      else if (c === '\n' && q !== '`') q = null;
      i++; continue;
    }
    if (c === '/' && d === '*') { const e = text.indexOf('*/', i + 2); const end = e < 0 ? n : e + 2; blank(i, end); i = end; continue; }
    if (kind === 'js' && c === '/' && d === '/') { let e = text.indexOf('\n', i); if (e < 0) e = n; blank(i, e); i = e; continue; }
    if (kind === 'html' && text.startsWith('<!--', i)) { const e = text.indexOf('-->', i + 4); const end = e < 0 ? n : e + 3; blank(i, end); i = end; continue; }
    if (kind === 'js' && (c === '"' || c === "'" || c === '`')) q = c;
    i++;
  }
  return out.join('');
}

// ---------- inspection ----------
const KIND = { css: 'css', html: 'html', js: 'js', jsx: 'js', mjs: 'js', cjs: 'js', ts: 'js', tsx: 'js' };
const COLOR_PROP = /color|background|border|fill|stroke|outline|shadow|caret|accent/;
const SPACING_PROP = /^(?:margin|padding)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?$|^(?:row-|column-|grid-)?gap$/;
const RADIUS_PROP = /^border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius$/;
const DYNAMIC = /\$\{|^\s*[$@]|\b(?:calc|clamp|min|max|env|color-mix)\(/;
const kebab = (s) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
const TW_UTIL = '(?:text|bg|border|fill|stroke|outline|ring|shadow|decoration|accent|caret|from|via|to|p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy]|rounded(?:-(?:t|r|b|l|tl|tr|br|bl|s|e|ss|se|es|ee))?|font)';
const TW_RE = new RegExp(`(?<![\\w-])((?:[a-z0-9-]{1,20}:){0,4})(-?)(${TW_UTIL})-\\[([^\\]\\s]{1,80})\\]`, 'g');

export function inspect(files, tokensInput, options = {}) {
  const tokens = compileTokens(tokensInput);
  if (!Array.isArray(files)) throw new DriftError('files must be an array of {path, content}.');
  const defined = new Set([...tokens.vars.keys(), ...tokens.extra]);
  const prepared = []; const skipped = [];
  for (const f of [...files].sort((a, b) => (a?.path > b?.path) - (a?.path < b?.path))) {
    if (!f || typeof f.path !== 'string' || typeof f.content !== 'string') throw new DriftError('Each file needs string "path" and "content".');
    const ext = (f.path.split('.').pop() || '').toLowerCase();
    const kind = KIND[ext];
    if (!kind) { skipped.push({ file: f.path, reason: 'unsupported file type' }); continue; }
    if (f.content.length > MAX_FILE_CHARS) { skipped.push({ file: f.path, reason: 'file too large' }); continue; }
    const text = stripComments(f.content, kind);
    prepared.push({ path: f.path, kind, text });
    for (const m of text.matchAll(/(--[\w-]{1,60})['"]?\s*:/g)) defined.add(m[1]);
  }

  const findings = []; let truncated = false;
  for (const file of prepared) {
    const { text, kind } = file;
    const starts = [0]; for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
    const pos = (idx) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= idx) lo = mid; else hi = mid - 1; } return { line: lo + 1, column: idx - starts[lo] + 1 }; };
    const seen = new Set();
    const add = (idx, ruleId, property, detected, expected, suggestion, message) => {
      const { line, column } = pos(idx);
      const key = `${line}:${column}:${ruleId}:${detected}`;
      if (seen.has(key)) return; seen.add(key);
      if (findings.length >= MAX_FINDINGS) { truncated = true; return; }
      findings.push({ ruleId, rule: RULES[ruleId].name, severity: RULES[ruleId].severity, file: file.path, line, column, property: clean(property, 40), detected: clean(detected), expected: clean(expected, 400), suggestion: suggestion ? clean(suggestion, 100) : null, message: clean(message, 300) });
    };
    const unsupported = (idx, prop, what, snippet) => add(idx, 'DD008', prop, snippet, 'n/a', null, `${what} is not analyzed.`);

    // value check for one design value of group g. `wrap(token)` builds the suggestion text.
    const compare = (idx, g, prop, detected, norm, wrap) => {
      const def = GROUPS[g]; const list = tokens.groups[g];
      if (!list) return;
      const hits = list.filter((t) => t.norm === norm);
      if (hits.length) {
        const one = hits.length === 1;
        add(idx, 'DD001', prop, detected, one ? `${g}.${hits[0].name} (${hits[0].raw})` : 'one of ' + hits.map((h) => `${g}.${h.name}`).join(', '), one ? wrap(hits[0]) : null,
          one ? `Hardcoded ${def.label} duplicates token "${hits[0].name}".` : `Hardcoded ${def.label} matches several tokens; pick the intended one.`);
      } else {
        const shown = list.slice(0, 12).map((t) => `${t.name}=${t.raw}`).join(', ') + (list.length > 12 ? ', …' : '');
        add(idx, def.rule, prop, detected, 'one of: ' + shown, null, `${def.label[0].toUpperCase() + def.label.slice(1)} is not in the design tokens.`);
      }
    };
    const varWrap = (t) => `var(${t.variable})`;
    const checkColors = (idx, prop, value, wrap = varWrap) => {
      const v = value.replace(/url\([^)]*\)/g, ' ');
      for (const m of v.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]{1,60}\)/g)) {
        const norm = normColor(m[0]);
        if (norm) compare(idx, 'colors', prop, m[0], norm, wrap);
      }
      const h = /hsla?\([^)]{0,60}\)/.exec(v);
      if (h) unsupported(idx, prop, 'hsl() color', h[0]);
    };
    const checkDecl = (idx, prop, rawValue) => {
      const value = rawValue.replace(/!important/i, '').trim();
      const tracked = COLOR_PROP.test(prop) || prop === 'font-size' || prop === 'font-weight' || SPACING_PROP.test(prop) || RADIUS_PROP.test(prop);
      if (!tracked || prop.startsWith('--') || !value) return;
      if (DYNAMIC.test(value)) return unsupported(idx, prop, 'Dynamic or computed value', value);
      if (/var\(/.test(value)) { if (COLOR_PROP.test(prop)) checkColors(idx, prop, value.replace(/var\([^)]*\)/g, ' ')); return; }
      if (COLOR_PROP.test(prop)) checkColors(idx, prop, value);
      if (prop === 'font-size') { const n = normLength(value); if (n !== null) compare(idx, 'fontSizes', prop, value, n, varWrap); }
      else if (prop === 'font-weight') { const n = normWeight(value); if (n !== null) compare(idx, 'fontWeights', prop, value, n, varWrap); }
      else if (SPACING_PROP.test(prop) || RADIUS_PROP.test(prop)) {
        const g = RADIUS_PROP.test(prop) ? 'radii' : 'spacing';
        for (const part of value.split(/[\s/]+/)) {
          let n = normLength(part); if (n === null || n === 0) continue;
          if (g === 'spacing') n = Math.abs(n);
          compare(idx, g, prop, part, n, varWrap);
        }
      }
    };

    // undefined var() references (all kinds)
    for (const m of text.matchAll(/var\(\s*(--[\w-]{1,60})/g)) {
      if (defined.has(m[1])) continue;
      const g = [...tokens.vars].find(([v]) => m[1].startsWith(`--${GROUPS[tokens.vars.get(v)].prefix}-`));
      const pool = g ? [...tokens.vars].filter(([, grp]) => grp === g[1]).map(([v]) => v).slice(0, 12).join(', ') : '';
      add(m.index, 'DD003', 'var()', m[1], pool ? 'a defined token such as: ' + pool : 'a declared CSS custom property', null, `CSS variable ${m[1]} is not defined by the tokens or any scanned file.`);
    }

    if (kind === 'css' || kind === 'html') {
      for (const m of text.matchAll(/(-{0,2}[a-zA-Z][\w-]{0,40})\s*:\s*([^;{}"']{1,500})/g)) checkDecl(m.index, m[1].toLowerCase(), m[2]);
    }
    if (kind === 'js') {
      if (/\b(?:styled(?:\.\w+|\([^)]{0,60}\))|css|keyframes|createGlobalStyle)\s*`/.test(text)) {
        unsupported(text.search(/\b(?:styled(?:\.\w+|\([^)]{0,60}\))|css|keyframes|createGlobalStyle)\s*`/), 'css``', 'CSS-in-JS template literal', 'tagged template');
      }
      for (const m of text.matchAll(/['"]?\b([a-zA-Z][a-zA-Z-]{2,40})['"]?\s*:\s*(?:(['"`])([^'"`\n]{0,300})\2|(-?\d+(?:\.\d+)?)(?![\w.]))/g)) {
        const prop = kebab(m[1]);
        if (m[4] !== undefined) {
          if (prop === 'font-weight') checkDecl(m.index, prop, m[4]);
          else if (prop === 'font-size' || SPACING_PROP.test(prop) || RADIUS_PROP.test(prop)) checkDecl(m.index, prop, m[4] === '0' ? '0' : m[4] + 'px');
        } else checkDecl(m.index, prop, m[3]);
      }
    }
    if (kind === 'js' || kind === 'html') {
      for (const m of text.matchAll(TW_RE)) {
        const [, variant, neg, util, val] = m;
        if (/^var\(/.test(val)) continue;
        const idx = m.index; const prop = `${util}-[…]`;
        if (DYNAMIC.test(val)) { unsupported(idx, prop, 'Tailwind arbitrary value with computed syntax', m[0]); continue; }
        const wrapFor = (t) => `${variant}${neg}${util}-[var(${t.variable})]`;
        const isColorUtil = /^(?:bg|border|fill|stroke|outline|ring|shadow|decoration|accent|caret|from|via|to|text)$/.test(util);
        if (isColorUtil && /^#|^rgba?\(/.test(val)) { checkColors(idx, prop, val, wrapFor); continue; }
        if (/^hsla?\(/.test(val)) { unsupported(idx, prop, 'hsl() color', m[0]); continue; }
        const num = normLength(val.replace(/^-/, ''));
        if (util === 'text' && num !== null) compare(idx, 'fontSizes', prop, val, normLength(val), wrapFor);
        else if (util === 'font' && /^\d{3}$/.test(val)) compare(idx, 'fontWeights', prop, val, normWeight(val), wrapFor);
        else if (util.startsWith('rounded') && num !== null && num !== 0) compare(idx, 'radii', prop, val, num, wrapFor);
        else if (/^(?:p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy])$/.test(util) && num !== null && num !== 0) compare(idx, 'spacing', prop, val, Math.abs(num), wrapFor);
      }
    }
  }

  findings.sort((a, b) => (a.file > b.file) - (a.file < b.file) || a.line - b.line || a.column - b.column || (a.ruleId > b.ruleId) - (a.ruleId < b.ruleId) || (a.detected > b.detected) - (a.detected < b.detected));
  const bySeverity = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
  const byRule = {};
  for (const f of findings) { bySeverity[f.severity]++; byRule[f.ruleId] = (byRule[f.ruleId] || 0) + 1; }
  return {
    tool: 'design-drift-inspector', version: VERSION,
    summary: { filesScanned: prepared.length, filesSkipped: skipped.length, total: findings.length, bySeverity, byRule: Object.fromEntries(Object.keys(byRule).sort().map((k) => [k, byRule[k]])), truncated },
    skipped, findings,
  };
}

export function exceeds(report, failOn) {
  if (!failOn) return false;
  const idx = SEVERITIES.indexOf(failOn);
  if (idx < 0) throw new DriftError(`Unknown severity "${clean(failOn, 20)}"; use error, warning or info.`);
  return SEVERITIES.slice(0, idx + 1).some((s) => report.summary.bySeverity[s] > 0);
}
