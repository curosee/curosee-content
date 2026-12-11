import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bodyHash, textFingerprint } from './lib/hash.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'content-hash.mjs');

test('the fingerprint changes with what a reader reads, and with nothing else', () => {
  const data = { title: 'T', description: 'D', faq: [{ q: 'Q', a: 'A' }], date: '2026-01-01', draft: true };
  const base = textFingerprint(data, 'Body.\n');
  assert.match(base, /^[0-9a-f]{16}$/);
  const { draft: _, ...rest } = data;
  assert.equal(textFingerprint({ ...rest, date: '2027-01-01', faq: [{ a: 'A', q: 'Q' }] }, '\r\nBody.\r\n\r\n'), base);
  assert.equal(textFingerprint({ title: 'T', description: 'D' }, 'B'), textFingerprint({ title: 'T', description: 'D', faq: [] }, 'B'));
  for (const changed of [{ ...data, title: 'U' }, { ...data, description: 'E' }, { ...data, faq: [{ q: 'Q', a: 'B' }] }]) {
    assert.notEqual(textFingerprint(changed, 'Body.\n'), base);
  }
  assert.notEqual(textFingerprint(data, 'Body!\n'), base);
});

test('content:hash prints the sourceHash and the fingerprint of every language', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'content-hash-'));
  const dir = path.join(root, 'content', 'articles', 'sample');
  mkdirSync(dir, { recursive: true });
  const write = (l, body) => writeFileSync(path.join(dir, `index.${l}.md`), `---\ntitle: T ${l}\ndescription: D\nsourceLocale: ar\n---\n\n${body}\n`);
  write('ar', 'Original.');
  write('en', 'Translated.');
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { env: { ...process.env, CONTENT_ROOT: root }, encoding: 'utf8' });
  const { status, stdout } = run('sample');
  const unknown = run('nope');
  rmSync(root, { recursive: true, force: true });
  const source = bodyHash('Original.');
  assert.equal(status, 0);
  assert.deepEqual(stdout.trim().split('\n'), [
    'articles/sample',
    `  ar  Text ${textFingerprint({ title: 'T ar', description: 'D' }, 'Original.')}  sourceHash ${source}  (source)`,
    `  en  Text ${textFingerprint({ title: 'T en', description: 'D' }, 'Translated.')}  sourceHash ${source}`,
  ]);
  assert.equal(unknown.status, 1);
});
