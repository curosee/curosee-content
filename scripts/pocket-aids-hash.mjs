#!/usr/bin/env node
// Sets translation.sourceHash in pocket-aid translations after you updated them to match the source text.
//
// Usage: npm run pocket-aids:hash -- <set> [locale...]     e.g. npm run pocket-aids:hash -- urge-surfing fr ar
//   Without locales: every translation of the set. Only run it for files you really brought up to date:
//   the hash is what tells content:check that a translation is stale.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import yaml from 'js-yaml';
import { CONTENT_DIR, KEY_RE, LOCALES, ROOT } from './lib/config.mjs';
import { POCKET_AIDS_COLLECTION, pocketAidHash } from './lib/pocket-aids.mjs';

const [key, ...only] = process.argv.slice(2);
const unknown = only.filter((l) => !LOCALES.includes(/** @type {any} */ (l)));
if (!key || !KEY_RE.test(key) || unknown.length) {
  console.error(unknown.length ? `unknown locale ${unknown.join(', ')}` : 'usage: npm run pocket-aids:hash -- <set> [locale...]');
  process.exit(2);
}

const fileOf = (locale) => path.join(CONTENT_DIR, POCKET_AIDS_COLLECTION, key, `index.${locale}.yml`);
const texts = new Map();
for (const locale of LOCALES) {
  const text = await readFile(fileOf(locale), 'utf8').catch(() => null);
  if (text) texts.set(locale, { text, data: yaml.load(text, { schema: yaml.CORE_SCHEMA }) });
}
const source = [...texts.values()].find((t) => t.data?.translation?.status === 'source');
if (!source) {
  console.error(`no source file (translation.status: source) in ${path.relative(ROOT, path.dirname(fileOf('en')))}`);
  process.exit(1);
}
const hash = pocketAidHash(source.data);

for (const [locale, { text, data }] of texts) {
  if (data?.translation?.status === 'source' || (only.length && !only.includes(locale))) continue;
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
