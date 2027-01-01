// Rewrites the YAML of every file the editor manages in Sveltia CMS's own style (lib/sveltia-yaml.mjs),
// so a save in the editor shows only what the person changed. Markdown bodies are left byte for byte.
// Collections, folders and formats come from editor/public/config.yml.
//
//   npm run content:format              rewrite
//   npm run content:format -- --check   list files not in that style, exit 1 if any
//
// Nothing is written if any file would parse differently afterwards (core schema, key order included).
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import yaml from 'js-yaml';
import { ROOT } from './lib/config.mjs';
import { sveltiaYaml } from './lib/sveltia-yaml.mjs';

const FENCE_RE = /^(---\r?\n)([\s\S]*?)(\r?\n---\r?\n?)/;
const check = process.argv.includes('--check');
const load = (/** @type {string} */ text) => yaml.load(text, { schema: yaml.CORE_SCHEMA });

const config = /** @type {{ collections: { name: string, folder: string, path: string, extension: string, format: string }[] }} */ (
  load(await readFile(path.join(ROOT, 'editor/public/config.yml'), 'utf8'))
);

/** @type {{ file: string, next: string }[]} */
const changes = [];
const problems = [];
let total = 0;
for (const c of config.collections) {
  if (!c.folder || !['yaml', 'yaml-frontmatter'].includes(c.format)) continue;
  const pattern = `${c.folder}/${c.path.replace('{{slug}}', '*')}.*.${c.extension}`;
  const files = execFileSync('git', ['ls-files', '--', pattern], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  for (const file of files) {
    total++;
    const text = (await readFile(path.join(ROOT, file), 'utf8')).replace(/^\uFEFF/, '');
    let source;
    let next;
    if (c.format === 'yaml') {
      source = text;
      next = `${sveltiaYaml(load(text))}\n`;
    } else {
      const m = FENCE_RE.exec(text);
      if (!m) {
        problems.push(`${file}: no frontmatter`);
        continue;
      }
      source = m[2];
      // The body (everything after the closing fence) stays as it is.
      next = `---\n${sveltiaYaml(load(m[2]))}\n---\n${text.slice(m[0].length)}`;
    }
    const after = c.format === 'yaml' ? next : /** @type {RegExpExecArray} */ (FENCE_RE.exec(next))[2];
    if (JSON.stringify(load(after)) !== JSON.stringify(load(source))) problems.push(`${file}: the data would change`);
    else if (next !== text) changes.push({ file, next });
  }
}

if (problems.length) {
  for (const p of problems) console.error(`error ${p}`);
  console.error(`${problems.length} problem(s); nothing written`);
  process.exit(1);
}
if (check) {
  for (const { file } of changes) console.error(`not in editor style: ${file}`);
  console.log(`${total} file(s), ${changes.length} not in editor style${changes.length ? ' (npm run content:format)' : ''}`);
  process.exit(changes.length ? 1 : 0);
}
for (const { file, next } of changes) await writeFile(path.join(ROOT, file), next);
console.log(`${total} file(s), ${changes.length} rewritten`);
