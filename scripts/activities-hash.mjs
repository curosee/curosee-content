#!/usr/bin/env node
// Prints the translation.sourceHash of activities (hash of the source-locale translated fields).
// `--write` updates translation.sourceHash in the other locale files of the given ids (or all ids) after you
// have updated their text to match the source. Usage: npm run activities:hash -- [--write] [id ...]
import { readFile, writeFile } from 'node:fs/promises';
import { CONTENT_DIR } from './lib/config.mjs';
import { activityHash, loadActivities } from './lib/activities.mjs';

const args = process.argv.slice(2);
const write = args.includes('--write');
const ids = args.filter((a) => !a.startsWith('--'));
const { entries } = await loadActivities(CONTENT_DIR);
let failed = 0;
for (const [id, byLocale] of entries) {
  if (ids.length && !ids.includes(id)) continue;
  const any = [...byLocale.values()][0];
  const source = any && byLocale.get(any.data.sourceLocale);
  if (!source) {
    console.error(`${id}: no source-locale file`);
    failed++;
    continue;
  }
  const hash = activityHash(source.data);
  console.log(`${id} ${hash}`);
  if (!write) continue;
  for (const entry of byLocale.values()) {
    if (entry === source) continue;
    const text = await readFile(entry.file, 'utf8');
    // Works for block (`  sourceHash: abc`) and flow (`translation: { status: machine, sourceHash: abc }`) YAML.
    const next = text.replace(/(\bsourceHash:\s*)["']?[0-9a-f]{16}["']?/, `$1${hash}`);
    if (next === text && !/\bsourceHash:/.test(text)) {
      console.error(`${entry.file}: no translation.sourceHash line to update`);
      failed++;
    } else if (next !== text) await writeFile(entry.file, next);
  }
}
for (const id of ids) if (!entries.has(id)) (console.error(`unknown activity ${id}`), failed++);
process.exit(failed ? 1 : 0);
