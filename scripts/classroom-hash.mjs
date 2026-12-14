#!/usr/bin/env node
// Classroom kit hashes.
// - Prints, for each language file of a kit, its hash: the "Text" of a review record (docs/classroom/standard.md).
// - Writes the French file's hash into translation.sourceHash of the translations, after you brought them up to date.
//
// Usage: npm run classroom:hash -- <kit> [locale...]     e.g. npm run classroom:hash -- my-sleep en
//   Without locales: every translation of the kit. Only name files you really brought up to date with the French
//   text: the hash is what tells content:check that a translation is stale.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import yaml from 'js-yaml';
import { CONTENT_DIR, KEY_RE, LOCALES, ROOT } from './lib/config.mjs';
import { CLASSROOM_COLLECTION, CLASSROOM_SOURCE_LOCALE, classroomKitHash } from './lib/classroom.mjs';

const [key, ...only] = process.argv.slice(2);
const unknown = only.filter((l) => !LOCALES.includes(/** @type {any} */ (l)));
if (!key || !KEY_RE.test(key) || unknown.length) {
  console.error(unknown.length ? `unknown locale ${unknown.join(', ')}` : 'usage: npm run classroom:hash -- <kit> [locale...]');
  process.exit(2);
}

const fileOf = (locale) => path.join(CONTENT_DIR, CLASSROOM_COLLECTION, key, `index.${locale}.yml`);
const files = new Map();
for (const locale of LOCALES) {
  const text = await readFile(fileOf(locale), 'utf8').catch(() => null);
  if (text) files.set(locale, { text, data: yaml.load(text, { schema: yaml.CORE_SCHEMA }) });
}
const source = files.get(CLASSROOM_SOURCE_LOCALE);
if (!source) {
  console.error(`${path.relative(ROOT, fileOf(CLASSROOM_SOURCE_LOCALE))} not found: a kit is written in French first`);
  process.exit(1);
}
const hash = classroomKitHash(source.data);

console.log('Text (review records):');
for (const [locale, { data }] of files) console.log(`  ${locale} ${classroomKitHash(data)}`);

for (const [locale, { text, data }] of files) {
  if (locale === CLASSROOM_SOURCE_LOCALE || (only.length && !only.includes(locale))) continue;
  if (data?.translation?.sourceHash === hash) continue;
  // Replace only the hash so the rest of the file keeps its formatting.
  const next = text.replace(/^(\s+sourceHash:).*$/m, `$1 "${hash}"`);
  if (next === text) {
    console.error(`${path.relative(ROOT, fileOf(locale))}: no "sourceHash:" line under translation:`);
    process.exitCode = 1;
    continue;
  }
  await writeFile(fileOf(locale), next);
  console.log(`${path.relative(ROOT, fileOf(locale))}: sourceHash ${hash}`);
}
