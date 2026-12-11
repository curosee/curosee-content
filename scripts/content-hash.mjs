#!/usr/bin/env node
// Prints, for each language of an article, page or author:
// - Text: the fingerprint to write in the "Text" column of its review record (docs/editorial/playbook.md → Record)
// - sourceHash: the value translations must carry in `translation.sourceHash`
// Usage: npm run content:hash -- <key> [<key> ...]
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { COLLECTIONS, CONTENT_DIR } from './lib/config.mjs';
import { parseFrontmatter } from './lib/frontmatter.mjs';
import { bodyHash, textFingerprint } from './lib/hash.mjs';

const keys = process.argv.slice(2);
if (!keys.length) console.error('usage: npm run content:hash -- <key> [<key> ...]');
let failed = keys.length ? 0 : 1;
for (const key of keys) {
  let found = false;
  for (const collection of COLLECTIONS) {
    const dir = path.join(CONTENT_DIR, collection, key);
    if (!existsSync(dir)) continue;
    const files = [];
    for (const name of (await readdir(dir)).sort()) {
      const locale = /^index\.([a-z]{2})\.md$/.exec(name)?.[1];
      if (locale) files.push({ locale, ...parseFrontmatter(await readFile(path.join(dir, name), 'utf8')) });
    }
    const source = files.find((f) => f.locale === f.data.sourceLocale);
    if (!source) continue;
    found = true;
    console.log(`${collection}/${key}`);
    for (const f of files) {
      console.log(`  ${f.locale}  Text ${textFingerprint(f.data, f.body)}  sourceHash ${bodyHash(source.body)}${f === source ? '  (source)' : ''}`);
    }
  }
  if (!found) {
    console.error(`${key}: no source-language file found`);
    failed = 1;
  }
}
process.exit(failed);
