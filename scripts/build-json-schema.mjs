#!/usr/bin/env node
// Generates schema/*.schema.json (JSON Schema draft 2020-12) from the zod schemas in scripts/lib/schema.mjs,
// for editors, the app loader and other tools. `--check` fails when the committed files are out of date.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { ROOT } from './lib/config.mjs';
import { crisisSchema } from './lib/crisis.mjs';
import { pocketAidSetSchema } from './lib/pocket-aids.mjs';
import { articleSchema, authorSchema, categoriesSchema, missingLocalesSchema, pageSchema, redirectsSchema } from './lib/schema.mjs';

const check = process.argv.includes('--check');
const outputs = {
  'article.frontmatter': [articleSchema, 'Frontmatter of content/articles/<key>/index.<locale>.md'],
  'page.frontmatter': [pageSchema, 'Frontmatter of content/pages/<key>/index.<locale>.md'],
  'author.frontmatter': [authorSchema, 'Frontmatter of content/authors/<key>/index.<locale>.md'],
  'pocket-aid-set': [pocketAidSetSchema, 'content/pocket-aids/<key>/index.<locale>.yml'],
  categories: [categoriesSchema, 'content/taxonomies/categories.yml'],
  'missing-locales': [missingLocalesSchema, 'content/missing-locales.yml'],
  redirects: [redirectsSchema, 'content/redirects.generated.json'],
  'crisis-resources': [crisisSchema, 'content/guidelines/crisis-resources.yml (cross-checks such as known label keys are in scripts/lib/crisis.mjs)'],
};

const dir = path.join(ROOT, 'schema');
await mkdir(dir, { recursive: true });
let stale = 0;
for (const [name, [schema, description]] of Object.entries(outputs)) {
  const json = { $id: `https://github.com/curosee/curosee-content/schema/${name}.schema.json`, description, ...z.toJSONSchema(schema) };
  const text = `${JSON.stringify(json, null, 2)}\n`;
  const file = path.join(dir, `${name}.schema.json`);
  if (check) {
    const current = existsSync(file) ? await readFile(file, 'utf8') : '';
    if (current !== text) {
      console.error(`schema/${name}.schema.json is out of date; run npm run schema:build`);
      stale++;
    }
  } else {
    await writeFile(file, text);
  }
}
if (check && stale) process.exit(1);
console.log(check ? 'JSON schemas are up to date' : `wrote ${Object.keys(outputs).length} schemas to schema/`);
