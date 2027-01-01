// Renews the "Language <locale>" row of review records for translations changed in the editor
// (lib/review-renew.mjs). Run by .github/workflows/review-renew.yml on cms/* pull requests, with
// CONTENT_ROOT pointing at the pull request's files; the script itself always comes from main.
//
//   node scripts/review-renew.mjs --by <login> --pr <number> --base <commit> <changed file>...
//
// `--base`: the commit before the push (in the CONTENT_ROOT repository). A row is renewed only if it was
// for the text at that commit and the push changed that text.
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from './lib/config.mjs';
import { REVIEWS_DIR } from './lib/editorial.mjs';
import { parseFrontmatter } from './lib/frontmatter.mjs';
import { textFingerprint } from './lib/hash.mjs';
import { renewLanguageRow } from './lib/review-renew.mjs';

const { values, positionals } = parseArgs({
  options: { by: { type: 'string' }, pr: { type: 'string' }, date: { type: 'string' }, base: { type: 'string' } },
  allowPositionals: true,
});
const by = values.by ?? '';
const pr = values.pr ? Number(values.pr) : undefined;
const date = values.date ?? new Date().toISOString().slice(0, 10);
const base = values.base ?? '';
if (!/^[0-9a-f]{7,40}$/.test(base)) throw new Error('--base <commit sha> is required');
/** @param {string} file */
const atBase = (file) => {
  try {
    return execFileSync('git', ['show', `${base}:${file}`], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
};
const ARTICLE_RE = /^content\/articles\/([a-z0-9-]+)\/index\.([a-z]{2})\.md$/;

let renewed = 0;
for (const file of positionals) {
  const m = ARTICLE_RE.exec(file);
  if (!m) continue;
  const [, key, locale] = m;
  const full = path.join(ROOT, file);
  if (!existsSync(full)) continue;
  const { data, body } = parseFrontmatter(await readFile(full, 'utf8'));
  if (data.sourceLocale === locale) {
    console.log(`${file}: source language: its rows are never renewed here`);
    continue;
  }
  if (data.draft === true) continue;
  const recordFile = path.join(ROOT, REVIEWS_DIR, `${key}.md`);
  if (!existsSync(recordFile)) continue;
  const before = atBase(file);
  if (before === null) {
    console.log(`${file}: new in this push, not renewed (it needs a real review)`);
    continue;
  }
  const old = parseFrontmatter(before);
  const previous = textFingerprint(old.data, old.body);
  const result = renewLanguageRow(await readFile(recordFile, 'utf8'), { locale, previous, fingerprint: textFingerprint(data, body), by, date, pr });
  console.log(`${file}: ${result.reason}`);
  if (result.renewed) {
    await writeFile(recordFile, result.record);
    renewed++;
  }
}
console.log(`${renewed} row(s) renewed`);
