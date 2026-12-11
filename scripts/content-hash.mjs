#!/usr/bin/env node
// Prints the translation.sourceHash to write in the translations of an article, page or author.
// Usage: npm run content:hash -- <key> [<key> ...]
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { COLLECTIONS, CONTENT_DIR } from './lib/config.mjs';
import { parseFrontmatter } from './lib/frontmatter.mjs';
import { bodyHash } from './lib/hash.mjs';

const keys = process.argv.slice(2);
if (!keys.length) console.error('usage: npm run content:hash -- <key> [<key> ...]');
let failed = keys.length ? 0 : 1;
for (const key of keys) {
  let found = false;
  for (const collection of COLLECTIONS) {
    const dir = path.join(CONTENT_DIR, collection, key);
    if (!existsSync(dir)) continue;
    for (const name of await readdir(dir)) {
      const { data, body } = parseFrontmatter(await readFile(path.join(dir, name), 'utf8'));
      if (name !== `index.${data.sourceLocale}.md`) continue;
      console.log(`${collection}/${key} ${bodyHash(body)}`);
      found = true;
    }
  }
  if (!found) {
    console.error(`${key}: no source-language file found`);
    failed = 1;
  }
}
process.exit(failed);
