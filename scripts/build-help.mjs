#!/usr/bin/env node
// Writes the "help lines by country" section of content/pages/help/index.<locale>.md from
// content/guidelines/crisis-resources.yml. content:check fails when the pages are out of date.
// When the source locale changes, translations that were up to date get the new sourceHash.
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CONTENT_DIR, LOCALES } from './lib/config.mjs';
import { loadCrisis, withNumbersSection } from './lib/crisis.mjs';
import { parseFrontmatter } from './lib/frontmatter.mjs';
import { bodyHash } from './lib/hash.mjs';

const crisis = await loadCrisis();
for (const p of crisis?.problems ?? []) console.log(`${p.level}: ${p.message}`);
if (!crisis?.data) process.exit(1);

const pages = new Map();
for (const locale of LOCALES) {
  const file = path.join(CONTENT_DIR, 'pages', 'help', `index.${locale}.md`);
  if (!existsSync(file)) continue;
  const text = await readFile(file, 'utf8');
  const { data, body } = parseFrontmatter(text);
  const next = withNumbersSection(body, crisis.data, locale);
  if (next === null) {
    console.error(`${file}: heading "## ${crisis.data.labels.numbersHeading[locale]}" not found`);
    process.exit(1);
  }
  pages.set(locale, { file, data, head: text.slice(0, text.length - body.length), body, next });
}

const source = pages.get([...pages.values()][0]?.data.sourceLocale);
const before = source && bodyHash(source.body);
const after = source && bodyHash(source.next);
for (const page of pages.values()) {
  const head = before !== after && page.data.translation?.sourceHash === before ? page.head.replace(before, after) : page.head;
  await writeFile(page.file, `${head}${page.next.trimEnd()}\n`);
}
console.log(`updated ${pages.size} help page(s)`);
