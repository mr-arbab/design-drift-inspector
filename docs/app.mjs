// Browser integration. Uses the shared engine; no network, no storage, no eval. Untrusted text is only set via textContent.
import { inspect, DriftError, VERSION } from '../src/engine.mjs';

const DEMO_TOKENS = {
  colors: { primary: '#FD5603', surface: '#FFFFFF', text: '#1A1A2E', accent: '#9CDAF9' },
  fontSizes: { sm: '14px', md: '16px', lg: '20px' },
  fontWeights: { regular: 400, bold: 700 },
  spacing: { 1: '4px', 2: '8px', 3: '12px', 4: '16px' },
  radii: { sm: '4px', md: '8px' },
};
const DEMO_SOURCE = `/* Synthetic demo */
.card {
  background: var(--color-surface);
  color: #1a1a2e;
  border: 1px solid #ff5604;
  padding: 13px 16px;
  border-radius: 6px;
  font-size: 15px;
  font-weight: 600;
  box-shadow: 0 2px 4px var(--color-shadow);
}`;

const $ = (id) => document.getElementById(id);
let lastReport = null;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function showError(msg) { const e = $('error'); e.textContent = msg; e.hidden = !msg; }

function render(report) {
  const sum = $('summary'); sum.replaceChildren();
  const s = report.summary;
  sum.append(el('span', 'chip', `${s.total} findings`));
  for (const k of ['error', 'warning', 'info']) sum.append(el('span', 'chip ' + k, `${s.bySeverity[k]} ${k}`));
  for (const [r, n] of Object.entries(s.byRule)) sum.append(el('span', 'chip', `${r}: ${n}`));
  const list = $('findings'); list.replaceChildren();
  if (!report.findings.length) list.append(el('p', null, '✅ No drift found in the supported syntax.'));
  for (const f of report.findings) {
    const d = el('div', 'finding ' + f.severity);
    d.append(el('h3', null, `${f.ruleId} ${f.rule} · ${f.severity} · line ${f.line}:${f.column}`));
    d.append(el('p', null, f.message));
    const found = el('p', null, 'Found: '); found.append(el('code', null, `${f.property}: ${f.detected}`)); d.append(found);
    d.append(el('p', null, 'Expected: ' + f.expected));
    if (f.suggestion) { const p = el('p', 'fix', 'Suggested: '); p.append(el('code', null, f.suggestion)); d.append(p); }
    list.append(d);
  }
  $('results').hidden = false;
}

function run() {
  showError('');
  try {
    const file = { path: 'input.' + $('kind').value, content: $('source').value };
    lastReport = inspect([file], $('tokens').value);
    render(lastReport);
  } catch (e) {
    lastReport = null; $('results').hidden = true;
    showError(e instanceof DriftError ? e.message : 'Unexpected error while inspecting.');
  }
}

$('demo').addEventListener('click', () => {
  $('tokens').value = JSON.stringify(DEMO_TOKENS, null, 2);
  $('source').value = DEMO_SOURCE; $('kind').value = 'css'; run();
});
$('run').addEventListener('click', run);
$('copy').addEventListener('click', async () => {
  if (!lastReport) return;
  try { await navigator.clipboard.writeText(JSON.stringify(lastReport, null, 2)); $('copy').textContent = 'Copied'; }
  catch { $('copy').textContent = 'Copy blocked — use Download'; }
  setTimeout(() => { $('copy').textContent = 'Copy JSON'; }, 1500);
});
$('download').addEventListener('click', () => {
  if (!lastReport) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(lastReport, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = `design-drift-report-v${VERSION}.json`; a.click();
  URL.revokeObjectURL(url);
});
