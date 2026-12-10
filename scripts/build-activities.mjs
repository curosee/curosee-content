#!/usr/bin/env node
// Builds data/activities.json, the deterministic offline-activity data file the app imports, from
// content/activities/<id>/index.<locale>.md and content/taxonomies/materials.yml. Refuses to build when the
// activities have validation errors. `--check` fails when the committed file is out of date (CI).
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CONTENT_DIR, ROOT } from './lib/config.mjs';
import { buildActivitiesData, loadActivities, loadMaterials, serializeActivitiesData, validateActivities } from './lib/activities.mjs';
import { activitiesDataSchema } from './lib/activities-schema.mjs';

const check = process.argv.includes('--check');
const materialsFile = path.join(CONTENT_DIR, 'taxonomies', 'materials.yml');
const activitiesDir = path.join(CONTENT_DIR, 'activities');
const out = path.join(ROOT, 'data', 'activities.json');

const { entries, issues } = await loadActivities(CONTENT_DIR);
const mats = await loadMaterials(materialsFile);
issues.push(...mats.issues);
if (mats.materials) issues.push(...validateActivities({ entries, materials: mats.materials, materialsFile, activitiesDir }));
const errors = issues.filter((i) => i.level === 'error');
if (errors.length || !mats.materials) {
  for (const e of errors.slice(0, 30)) console.error(`${path.relative(ROOT, e.file)}: ${e.message}`);
  console.error(`${errors.length} activity error(s); run npm run content:check`);
  process.exit(1);
}

const data = buildActivitiesData(entries, mats.materials);
activitiesDataSchema.parse(data);
const text = serializeActivitiesData(data);
if (check) {
  const current = existsSync(out) ? await readFile(out, 'utf8') : '';
  if (current !== text) {
    console.error('data/activities.json is out of date; run npm run activities:build');
    process.exit(1);
  }
  console.log(`data/activities.json is up to date (${data.activities.length} activities)`);
} else {
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, text);
  console.log(`wrote data/activities.json (${data.activities.length} activities, ${Object.keys(data.materials).length} materials)`);
}
