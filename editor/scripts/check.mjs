#!/usr/bin/env node
// Validates the editor: npm run check [-- --dist]
//  1. public/config.yml against the JSON schema shipped with the pinned @sveltia/cms version;
//  2. security and workflow rules (backend, editorial workflow, i18n, media, CSP);
//  3. every collection against the content schema in schema/*.schema.json (fields, required, options, limits, patterns);
//  4. every file in content/ against the config (layout, unknown keys, values shared between languages);
//  5. the same security headers in public/_headers, deploy/Caddyfile and deploy/nginx.conf;
//  6. with --dist: the built dist/ (Subresource Integrity, no external scripts, noindex files).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import Ajv from 'ajv';
import yaml from 'js-yaml';
import { checkCollectionContent } from './lib/content-compare.mjs';
import { headersFor, parseCaddyHeaders, parseHeadersFile, parseNginxHeaders } from './lib/headers.mjs';
import { LOCALES, checkConfigPolicy, compareHeaderSets } from './lib/policy.mjs';
import { compareCollection } from './lib/schema-compare.mjs';

const EDITOR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { values: args } = parseArgs({ options: { dist: { type: 'boolean', default: false }, root: { type: 'string' } } });
const ROOT = path.resolve(args.root ?? process.env.CONTENT_ROOT ?? path.join(EDITOR, '..'));

/**
 * Content schema of each collection: schema/<name>.schema.json, generated from scripts/lib by `npm run schema:build`.
 * A collection whose schema does not exist yet is reported as pending (warning), not as an error.
 */
const SCHEMA_FILES = {
  articles: ['article.frontmatter'],
  pages: ['page.frontmatter'],
  authors: ['author.frontmatter'],
  'pocket-aids': ['pocket-aid-set', 'pocket-aid.frontmatter', 'pocket-aid'],
  activities: ['activity.frontmatter', 'activity'],
  classroom: ['classroom'],
};

const errors = [];
const warnings = [];
const section = (title) => console.log(`\n${title}`);

// 1. Sveltia's own schema ----------------------------------------------------------------------------------------------
section('Config against the @sveltia/cms schema');
const configText = readFileSync(path.join(EDITOR, 'public/config.yml'), 'utf8');
if (/^\s*<<\s*:/m.test(configText)) errors.push('config.yml: YAML merge keys (<<) are not supported by the CMS parser');
const config = yaml.load(configText);
const sveltiaSchema = JSON.parse(readFileSync(path.join(EDITOR, 'node_modules/@sveltia/cms/schema/sveltia-cms.json'), 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: false, logger: false, validateFormats: false });
const validate = ajv.compile(sveltiaSchema);
if (!validate(config)) {
  // A wrong field fails every branch of the anyOf that lists the field types; the deepest paths point at the cause.
  const all = validate.errors ?? [];
  const depth = (e) => e.instancePath.split('/').length;
  const deepest = Math.max(...all.map(depth));
  for (const e of all.filter((x) => depth(x) === deepest)) errors.push(`config.yml${e.instancePath}: ${e.message} ${JSON.stringify(e.params)}`);
}
const cmsVersion = JSON.parse(readFileSync(path.join(EDITOR, 'node_modules/@sveltia/cms/package.json'), 'utf8')).version;
const pinned = JSON.parse(readFileSync(path.join(EDITOR, 'package.json'), 'utf8')).devDependencies['@sveltia/cms'];
if (!/^\d+\.\d+\.\d+$/.test(pinned)) errors.push(`package.json: @sveltia/cms must be pinned to an exact version (is ${pinned})`);
if (pinned !== cmsVersion) errors.push(`installed @sveltia/cms ${cmsVersion} differs from package.json ${pinned}: run npm ci`);
console.log(`  @sveltia/cms ${cmsVersion}, ${config.collections?.length ?? 0} collections`);

// 2 and 5. Policy and headers ------------------------------------------------------------------------------------------
section('Security rules and response headers');
const headerRules = parseHeadersFile(readFileSync(path.join(EDITOR, 'public/_headers'), 'utf8'));
const pagesHeaders = headersFor(headerRules, '/index.html');
delete pagesHeaders['Cache-Control'];
const headerSets = {
  'public/_headers': pagesHeaders,
  'deploy/Caddyfile': parseCaddyHeaders(readFileSync(path.join(EDITOR, 'deploy/Caddyfile'), 'utf8')),
  'deploy/nginx.conf': parseNginxHeaders(readFileSync(path.join(EDITOR, 'deploy/nginx.conf'), 'utf8')),
};
errors.push(...compareHeaderSets(headerSets));
errors.push(...checkConfigPolicy(config, pagesHeaders['Content-Security-Policy']));
const indexHtml = readFileSync(path.join(EDITOR, 'index.html'), 'utf8');
if (!/<meta name="robots" content="noindex/.test(indexHtml)) errors.push('index.html: robots noindex meta missing');
if (!/^User-agent: \*\nDisallow: \/$/m.test(readFileSync(path.join(EDITOR, 'public/robots.txt'), 'utf8'))) errors.push('public/robots.txt must disallow everything');

// 3 and 4. Collections against schemas and content ---------------------------------------------------------------------
section('Collections against the content schemas and files');
const categoriesFile = path.join(ROOT, 'content/taxonomies/categories.yml');
const categories = existsSync(categoriesFile) ? Object.keys(yaml.load(readFileSync(categoriesFile, 'utf8')) ?? {}) : undefined;
const materialsFile = path.join(ROOT, 'content/taxonomies/materials.yml');
const materials = existsSync(materialsFile) ? Object.keys(yaml.load(readFileSync(materialsFile, 'utf8')) ?? {}) : undefined;
/** Select options that must equal a taxonomy file (the schema only has a key pattern for them). */
const optionSource = (fieldPath) => ({ category: categories, materials })[fieldPath];
const collectionNames = new Set((config.collections ?? []).map((c) => c.name));
for (const name of Object.keys(SCHEMA_FILES)) if (!collectionNames.has(name)) errors.push(`collection ${name} is missing from config.yml`);

for (const collection of config.collections ?? []) {
  const content = await checkCollectionContent({ root: ROOT, collection, locales: config.i18n?.locales ?? LOCALES });
  errors.push(...content.errors);
  warnings.push(...content.warnings);
  const candidates = SCHEMA_FILES[collection.name];
  if (!candidates) {
    errors.push(`${collection.name}: no content schema is mapped to this collection in scripts/check.mjs`);
    continue;
  }
  const schemaFile = candidates.map((n) => path.join(ROOT, 'schema', `${n}.schema.json`)).find((f) => existsSync(f));
  if (!schemaFile) {
    warnings.push(
      `${collection.name}: PENDING, no schema/${candidates[0]}.schema.json yet, so the fields are not compared (${content.entries} entries checked for layout and keys only)`,
    );
    console.log(`  ${collection.name}: pending schema, ${content.entries} entries`);
    continue;
  }
  const schema = JSON.parse(readFileSync(schemaFile, 'utf8'));
  const before = errors.length;
  errors.push(
    ...compareCollection({
      schema,
      fields: collection.fields,
      collection: collection.name,
      hasBody: collection.format !== 'yaml' && collection.format !== 'yml',
      samples: content.samples,
      optionSource,
    }),
  );
  console.log(`  ${collection.name}: ${path.basename(schemaFile)}, ${content.entries} entries, ${errors.length - before ? 'MISMATCH' : 'ok'}`);
}

// 6. Built site ---------------------------------------------------------------------------------------------------------
if (args.dist) {
  section('Built site (dist/)');
  const dist = path.join(EDITOR, 'dist');
  if (!existsSync(path.join(dist, 'index.html'))) errors.push('dist/index.html missing: run npm run build first');
  else {
    const html = readFileSync(path.join(dist, 'index.html'), 'utf8');
    if (/<script(?![^>]*\bsrc=)[^>]*>/.test(html)) errors.push('dist/index.html: inline script (the CSP blocks it)');
    if (/\b(?:src|href)="(?:https?:)?\/\//.test(html)) errors.push('dist/index.html: external URL in src/href');
    const tags = [...html.matchAll(/<(script|link)\b[^>]*>/g)].map((m) => m[0]);
    let checked = 0;
    for (const tag of tags) {
      const isCode = tag.startsWith('<script') || /rel="(?:stylesheet|modulepreload)"/.test(tag);
      if (!isCode) continue;
      const file = /(?:src|href)="\/([^"]+)"/.exec(tag)?.[1];
      const integrity = /integrity="(sha384-[^"]+)"/.exec(tag)?.[1];
      if (!file || !integrity) {
        errors.push(`dist/index.html: ${tag} has no integrity attribute`);
        continue;
      }
      const actual = `sha384-${createHash('sha384').update(readFileSync(path.join(dist, file))).digest('base64')}`;
      if (actual !== integrity) errors.push(`dist/index.html: integrity of ${file} does not match the file`);
      checked++;
    }
    if (!checked) errors.push('dist/index.html: no script with integrity found');
    for (const file of ['config.yml', '_headers', 'robots.txt']) {
      if (!existsSync(path.join(dist, file))) errors.push(`dist/${file} missing`);
    }
    if (existsSync(path.join(dist, 'config.yml')) && readFileSync(path.join(dist, 'config.yml'), 'utf8') !== configText) errors.push('dist/config.yml is stale: rebuild');
    const maps = readdirSync(path.join(dist, 'assets')).filter((f) => f.endsWith('.map'));
    if (maps.length) warnings.push(`dist/assets: ${maps.length} source maps are published`);
    console.log(`  ${checked} entry script(s) with matching SRI`);
  }
}

// Report ----------------------------------------------------------------------------------------------------------------
for (const w of warnings) console.log(`warning: ${w}`);
for (const e of errors) console.log(`error: ${e}`);
console.log(`\n${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
