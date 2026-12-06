import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspect, compileTokens, DriftError, exceeds } from '../src/engine.mjs';

const tokens = readFileSync(new URL('../examples/tokens.json', import.meta.url), 'utf8');
const run = (content, path = 'a.css') => inspect([{ path, content }], tokens);
const ids = (r) => r.findings.map((f) => f.ruleId);

test('valid token usage yields no findings', () => {
  const r = run('.a{color:var(--color-text);padding:var(--space-2);border-radius:var(--radius-md);font-size:var(--font-size-md);margin:0}');
  assert.equal(r.summary.total, 0);
});
test('hardcoded matching color suggests the token; rgb and short hex normalised', () => {
  const r = run('.a{color:#fd5603;background:rgb(255, 255, 255);border-color:#FFF}');
  assert.deepEqual(ids(r), ['DD001', 'DD001', 'DD001']);
  assert.equal(r.findings[0].suggestion, 'var(--color-primary)');
  assert.equal(r.findings[1].suggestion, 'var(--color-surface)');
});
test('off-system color is an error with allowed values and no invented suggestion', () => {
  const [f] = run('.a{color:#123456}').findings;
  assert.equal(f.ruleId, 'DD002'); assert.equal(f.severity, 'error');
  assert.equal(f.suggestion, null); assert.match(f.expected, /primary=#FD5603/);
});
test('ambiguous matches are not given a suggestion', () => {
  const t = { spacing: { a: '8px', b: '0.5rem' } };
  const r = inspect([{ path: 'x.css', content: '.a{margin:8px}' }], t);
  assert.equal(r.findings[0].suggestion, null); assert.match(r.findings[0].expected, /spacing\.a, spacing\.b/);
});
test('undefined token reference; custom properties declared in scanned files are defined', () => {
  assert.deepEqual(ids(run('.a{color:var(--color-nope)}')), ['DD003']);
  assert.equal(run(':root{--local:1px}.a{margin:var(--local)}').summary.total, 0);
});
test('typography drift', () => {
  assert.deepEqual(ids(run('.a{font-size:15px;font-weight:600}')), ['DD004', 'DD005']);
  assert.deepEqual(ids(run('.a{font-weight:bold;font-size:1.5rem}')), ['DD001', 'DD001']);
});
test('spacing drift, shorthand and zero', () => {
  const r = run('.a{padding:0 13px 8px;margin:-8px;gap:7px}');
  assert.deepEqual(r.findings.map((f) => f.detected), ['8px', '13px', '-8px', '7px']);
  assert.deepEqual(r.findings.map((f) => f.ruleId), ['DD001', 'DD006', 'DD001', 'DD006']);
});
test('border-radius drift', () => {
  assert.deepEqual(ids(run('.a{border-radius:6px;border-top-left-radius:4px}')), ['DD007', 'DD001']);
});
test('JSX literal styles', () => {
  const r = run("const s = <b style={{ padding: 13, fontSize: 14, color: '#abcdef', borderRadius: 8 }} />;", 'a.jsx');
  assert.deepEqual(r.findings.map((f) => f.ruleId), ['DD006', 'DD001', 'DD002', 'DD001']);
});
test('Tailwind arbitrary values', () => {
  const r = run('<div className="hover:bg-[#FD5603] text-[15px] p-[13px] rounded-[8px] w-[13px] bg-[var(--color-nope)]" />', 'a.tsx');
  assert.deepEqual(r.findings.map((f) => f.ruleId), ['DD001', 'DD004', 'DD006', 'DD001', 'DD003']);
  assert.equal(r.findings[0].suggestion, 'hover:bg-[var(--color-primary)]');
});
test('comments are ignored; line numbers survive', () => {
  const r = run('/* color:#abcdef; */\n\n.a{ /* padding:13px */ margin:7px }');
  assert.equal(r.findings.length, 1); assert.equal(r.findings[0].line, 3);
  assert.equal(run("// color: '#abcdef'\nconst u = 'http://x.dev'; /* padding: 13 */", 'a.js').summary.total, 0);
});
test('unsupported syntax is reported as info', () => {
  const r = run('.a{padding:calc(1px + 2px);color:hsl(1,2%,3%);margin:$gap}');
  assert.deepEqual(ids(r), ['DD008', 'DD008', 'DD008']);
  assert.equal(run('const A = styled.div`color:#abc;`', 'a.js').findings[0].ruleId, 'DD008');
});
test('invalid input raises DriftError', () => {
  assert.throws(() => compileTokens('{nope'), DriftError);
  assert.throws(() => compileTokens({}), DriftError);
  assert.throws(() => compileTokens({ colors: { a: 'banana' } }), DriftError);
  assert.throws(() => compileTokens({ colors: { 'a b': '#fff' } }), DriftError);
  assert.throws(() => inspect('x', tokens), DriftError);
  assert.throws(() => inspect([{ path: 1 }], tokens), DriftError);
});
test('deterministic regardless of file order', () => {
  const a = { path: 'b.css', content: '.a{color:#123456}' }, b = { path: 'a.css', content: '.a{margin:7px}' };
  assert.equal(JSON.stringify(inspect([a, b], tokens)), JSON.stringify(inspect([b, a], tokens)));
});
test('engine is browser-compatible (no node imports)', () => {
  const src = readFileSync(new URL('../src/engine.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /\bimport\b.*from|require\(|process\.|node:/);
});
test('untrusted input: control chars sanitised, huge/hostile input stays bounded', () => {
  const r = run('.a{color:#123456;margin:\u001b[31m7px}');
  assert.ok(r.findings.every((f) => !/[\u0000-\u001f]/.test(JSON.stringify(f).replace(/\\u/g, ''))));
  const t0 = Date.now();
  inspect([{ path: 'x.css', content: 'a:'.repeat(200000) + '(((' + '{'.repeat(50000) }, { path: 'y.tsx', content: 'bg-['.repeat(100000) }], tokens);
  assert.ok(Date.now() - t0 < 5000);
  assert.equal(inspect([{ path: 'x.css', content: '.a{color:#123456}'.repeat(10000) }], tokens).summary.truncated, true);
  assert.equal(inspect([{ path: 'x.exe', content: 'x' }], tokens).skipped.length, 1);
});
test('exceeds thresholds', () => {
  const r = run('.a{margin:7px}');
  assert.equal(exceeds(r, 'error'), false); assert.equal(exceeds(r, 'warning'), true); assert.equal(exceeds(r, null), false);
});
