import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, symlinkSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const bin = new URL('../bin/design-drift.mjs', import.meta.url).pathname;
const tok = new URL('../examples/tokens.json', import.meta.url).pathname;
const ex = new URL('../examples', import.meta.url).pathname;
const cli = (...a) => spawnSync(process.execPath, [bin, ...a], { encoding: 'utf8' });

test('help and version exit 0', () => {
  assert.equal(cli('--help').status, 0); assert.match(cli('--help').stdout, /Usage/);
  assert.equal(cli('--version').stdout.trim(), '0.1.0');
});
test('scan exits 0 by default and emits valid deterministic JSON', () => {
  const a = cli('scan', ex, '--tokens', tok, '--format', 'json'), b = cli('scan', ex, '--tokens', tok, '--format', 'json');
  assert.equal(a.status, 0); assert.equal(a.stdout, b.stdout);
  const j = JSON.parse(a.stdout); assert.ok(j.summary.total > 10); assert.ok(j.findings[0].file);
});
test('CI thresholds exit 1', () => {
  assert.equal(cli('scan', ex, '--tokens', tok, '--fail-on', 'error').status, 1);
  assert.equal(cli('scan', ex, '--tokens', tok, '--strict').status, 1);
});
test('invalid input exits 2', () => {
  assert.equal(cli('scan', ex).status, 2);
  assert.equal(cli('scan', ex, '--tokens', '/nope.json').status, 2);
  assert.equal(cli('scan', '/nope', '--tokens', tok).status, 2);
  assert.equal(cli('scan', ex, '--tokens', tok, '--fail-on', 'x').status, 2);
  assert.equal(cli('bogus').status, 2);
});
test('skips hidden dirs, dependencies, symlinks and binaries; read-only', () => {
  const d = mkdtempSync(join(tmpdir(), 'dd-'));
  const bad = '.a{color:#123456}';
  for (const p of ['.hid', 'node_modules']) { mkdirSync(join(d, p)); writeFileSync(join(d, p, 'x.css'), bad); }
  writeFileSync(join(d, 'real.css'), '.a{margin:var(--space-1)}');
  writeFileSync(join(d, 'bin.css'), Buffer.from([0x2e, 0, 0x61]));
  writeFileSync(join(d, 'gen.css'), '/* @generated */' + bad);
  writeFileSync(join(d, 'real.css.bak'), bad);
  symlinkSync(join(d, 'real.css'), join(d, 'link.css'));
  const j = JSON.parse(cli('scan', d, '--tokens', tok, '--format', 'json').stdout);
  assert.equal(j.summary.total, 0); assert.equal(j.summary.filesScanned, 1);
  const reasons = j.skipped.map((s) => s.reason);
  for (const r of ['hidden', 'binary', 'symlink', 'generated header']) assert.ok(reasons.includes(r), r);
});
