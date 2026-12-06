#!/usr/bin/env node
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep, basename } from 'node:path';
import { inspect, exceeds, DriftError, VERSION, MAX_FILE_CHARS, SEVERITIES } from '../src/engine.mjs';

const HELP = `Design Drift Inspector ${VERSION} — Stop AI agents from breaking your design system.

Usage:
  design-drift scan <path> --tokens <tokens.json> [options]

Options:
  --tokens <file>     Design tokens JSON (required)
  --format <f>        text (default) or json
  --fail-on <sev>     Exit 1 if findings at this severity or higher exist (error|warning|info)
  --strict            Same as --fail-on warning
  -h, --help          Show this help
  -v, --version       Show version

Exit codes: 0 scan ok · 1 CI threshold exceeded · 2 invalid input or error
Scans are read-only. Dependencies, generated files, hidden dirs, binaries and symlinks are skipped.`;

const EXT = new Set(['css', 'html', 'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx']);
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'coverage', 'vendor', 'out']);

function collect(root) {
  const files = []; const skipped = [];
  const st = lstatSync(root);
  if (st.isSymbolicLink()) throw new DriftError('Refusing to scan a symlink: ' + root);
  const base = st.isDirectory() ? root : resolve(root, '..');
  const visit = (p) => {
    const s = lstatSync(p);
    const rel = relative(base, p).split(sep).join('/') || basename(p);
    if (s.isSymbolicLink()) return skipped.push({ file: rel, reason: 'symlink' });
    if (s.isDirectory()) {
      for (const name of readdirSync(p).sort()) {
        if (name.startsWith('.')) { skipped.push({ file: rel + '/' + name, reason: 'hidden' }); continue; }
        if (SKIP_DIRS.has(name)) { skipped.push({ file: rel + '/' + name, reason: 'dependency/generated directory' }); continue; }
        visit(join(p, name));
      }
      return;
    }
    if (!s.isFile()) return;
    const ext = p.split('.').pop().toLowerCase();
    if (!EXT.has(ext)) return;
    if (/\.min\.|\.map$/.test(p)) return skipped.push({ file: rel, reason: 'minified/generated' });
    if (s.size > MAX_FILE_CHARS) return skipped.push({ file: rel, reason: 'file too large' });
    const buf = readFileSync(p);
    if (buf.includes(0)) return skipped.push({ file: rel, reason: 'binary' });
    const content = buf.toString('utf8');
    if (/@generated|DO NOT EDIT/i.test(content.slice(0, 300))) return skipped.push({ file: rel, reason: 'generated header' });
    files.push({ path: rel, content });
  };
  visit(root);
  return { files, skipped };
}

function parse(argv) {
  const o = { cmd: null, path: null, tokens: null, format: 'text', failOn: null };
  const need = (i, f) => { if (i + 1 >= argv.length) throw new DriftError(`${f} needs a value.`); return argv[i + 1]; };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') o.help = true;
    else if (a === '-v' || a === '--version') o.version = true;
    else if (a === '--tokens') o.tokens = need(i++, a);
    else if (a === '--format') o.format = need(i++, a);
    else if (a === '--fail-on') o.failOn = need(i++, a);
    else if (a === '--strict') o.failOn = 'warning';
    else if (a.startsWith('-')) throw new DriftError('Unknown option: ' + a);
    else if (!o.cmd) o.cmd = a;
    else if (!o.path) o.path = a;
    else throw new DriftError('Unexpected argument: ' + a);
  }
  return o;
}

const safe = (s) => String(s).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ');

function text(report) {
  const L = [];
  for (const f of report.findings) {
    L.push(`${safe(f.file)}:${f.line}:${f.column}  ${f.severity.toUpperCase()}  ${f.ruleId} ${f.rule}`);
    L.push(`  ${safe(f.message)}`);
    L.push(`  found:    ${safe(f.property)}: ${safe(f.detected)}`);
    L.push(`  expected: ${safe(f.expected)}`);
    if (f.suggestion) L.push(`  fix:      ${safe(f.suggestion)}`);
  }
  const s = report.summary;
  L.push('', `Scanned ${s.filesScanned} file(s), skipped ${s.filesSkipped}. ${s.total} finding(s): ` + SEVERITIES.map((k) => `${s.bySeverity[k]} ${k}`).join(', ') + '.');
  if (s.truncated) L.push('Output truncated at the findings limit.');
  return L.join('\n');
}

function main(argv) {
  const o = parse(argv);
  if (o.help || (!o.cmd && !o.version)) { console.log(HELP); return 0; }
  if (o.version) { console.log(VERSION); return 0; }
  if (o.cmd !== 'scan') throw new DriftError('Unknown command: ' + safe(o.cmd));
  if (!o.path) throw new DriftError('Missing <path> to scan.');
  if (!o.tokens) throw new DriftError('Missing --tokens <file>.');
  if (!['text', 'json'].includes(o.format)) throw new DriftError('--format must be text or json.');
  if (o.failOn && !SEVERITIES.includes(o.failOn)) throw new DriftError('--fail-on must be error, warning or info.');
  let tokens;
  try { tokens = readFileSync(o.tokens, 'utf8'); } catch (e) { throw new DriftError('Cannot read tokens file: ' + o.tokens); }
  let walked;
  try { walked = collect(resolve(o.path)); } catch (e) { if (e instanceof DriftError) throw e; throw new DriftError('Cannot read path: ' + o.path); }
  const report = inspect(walked.files, tokens);
  report.skipped = [...walked.skipped, ...report.skipped].sort((a, b) => (a.file > b.file) - (a.file < b.file));
  report.summary.filesSkipped = report.skipped.length;
  console.log(o.format === 'json' ? JSON.stringify(report, null, 2) : text(report));
  return exceeds(report, o.failOn) ? 1 : 0;
}

try { process.exitCode = main(process.argv.slice(2)); }
catch (e) {
  if (!(e instanceof DriftError)) console.error('Unexpected error:', e.message); else console.error('Error: ' + e.message);
  process.exitCode = 2;
}
