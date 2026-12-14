// Writes the field tables of docs/classroom/format.md from the classroom schemas. Usage: npm run classroom:doc
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { formatDocTables, replaceGenerated } from './lib/classroom-doc.mjs';

const file = fileURLToPath(new URL('../docs/classroom/format.md', import.meta.url));
const doc = await readFile(file, 'utf8');
const next = replaceGenerated(doc, formatDocTables());
if (next === doc) console.log('docs/classroom/format.md: field tables up to date');
else {
  await writeFile(file, next);
  console.log('docs/classroom/format.md: field tables written');
}
