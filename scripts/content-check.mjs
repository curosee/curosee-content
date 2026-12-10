#!/usr/bin/env node
// content:check: validates the content repository. Fails (exit 1) on errors; prints warnings.
//
// Checks
// - layout: content/<collection>/<key>/index.<locale>.md, ASCII kebab-case keys, no stray files
// - frontmatter: strict zod schema per collection (scripts/lib/schema.mjs), translationKey == folder,
//   sourceLocale file present and consistent, draft => draftReason, category/author exist
// - locales: every locale present per key, or listed in content/missing-locales.yml
// - body: forbidden residue (chat.openai.com, REF [^n^], control chars, raw HTML, WP markup) is an error
//   in published files and a warning in drafts; footnote refs/defs match; internal links and images
//   resolve; no external images; alt text; duplicate paragraphs; stale translation sourceHash
// - media: files under media/ within the budget (warn > 400 KB, fail > 1 MB), allowed extensions
// - redirects: content/redirects.generated.json schema, unique sources, targets exist (warn when a target is
//   a draft in every locale)
//
// Usage: node scripts/content-check.mjs [--strict] [--quiet]
//   --strict  warnings fail too    --quiet  only print errors and the summary
import { existsSync } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import yaml from 'js-yaml';
import { imageSize } from 'image-size';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import { visit } from 'unist-util-visit';
import {
  COLLECTIONS,
  CONTENT_DIR,
  KEY_RE,
  KNOWN_APP_ROUTES,
  KNOWN_APP_ROUTE_PREFIXES,
  LOCALES,
  MEDIA_DIR,
  MEDIA_EXTENSIONS,
  MEDIA_MAX_BYTES,
  MEDIA_MAX_DIMENSION,
  MEDIA_WARN_BYTES,
  ROOT,
} from './lib/config.mjs';
import { parseFrontmatter } from './lib/frontmatter.mjs';
import { bodyHash } from './lib/hash.mjs';
import { duplicateParagraphs, footnotes } from './lib/lint.mjs';
import { FORBIDDEN_PATTERNS, SUSPICIOUS_PATTERNS, findPatterns } from './lib/patterns.mjs';
import { SCHEMAS, categoriesSchema, missingLocalesSchema, redirectsSchema } from './lib/schema.mjs';

const { values: args } = parseArgs({ options: { strict: { type: 'boolean', default: false }, quiet: { type: 'boolean', default: false } } });

/** @type {{ level: 'error' | 'warning', file: string, message: string }[]} */
const issues = [];
const error = (file, message) => issues.push({ level: 'error', file: rel(file), message });
const warn = (file, message) => issues.push({ level: 'warning', file: rel(file), message });
const rel = (file) => (path.isAbsolute(file) ? path.relative(ROOT, file) : file);

const markdown = unified().use(remarkParse).use(remarkGfm);

// ---------------------------------------------------------------------------------------------
// Shared data files.
const categoriesFile = path.join(CONTENT_DIR, 'taxonomies', 'categories.yml');
const categories = await loadYaml(categoriesFile, categoriesSchema, {});
const missingFile = path.join(CONTENT_DIR, 'missing-locales.yml');
const missingLocales = existsSync(missingFile) ? await loadYaml(missingFile, missingLocalesSchema, {}) : {};

/**
 * @typedef {{ collection: string, key: string, locale: string, file: string, data: any, body: string, valid: boolean }} Entry
 */
/** @type {Map<string, Map<string, Map<string, Entry>>>} collection → key → locale → entry */
const entries = new Map();

// ---------------------------------------------------------------------------------------------
// Pass 1: layout + frontmatter.
for (const collection of COLLECTIONS) {
  const dir = path.join(CONTENT_DIR, collection);
  /** @type {Map<string, Map<string, Entry>>} */
  const byKey = new Map();
  entries.set(collection, byKey);
  if (!existsSync(dir)) continue;
  for (const dirent of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, dirent.name);
    if (dirent.name.startsWith('.')) continue;
    if (!dirent.isDirectory()) {
      error(full, `unexpected file; entries are folders content/${collection}/<key>/index.<locale>.md`);
      continue;
    }
    const key = dirent.name;
    if (!KEY_RE.test(key)) error(full, 'folder name must be ASCII kebab-case (a-z, 0-9, -)');
    /** @type {Map<string, Entry>} */
    const byLocale = new Map();
    byKey.set(key, byLocale);
    for (const f of await readdir(full, { withFileTypes: true })) {
      const file = path.join(full, f.name);
      if (f.name.startsWith('.')) continue;
      const m = /^index\.([a-z]{2})\.md$/.exec(f.name);
      if (!f.isFile() || !m || !LOCALES.includes(/** @type {any} */ (m[1]))) {
        error(file, `unexpected file; expected index.<${LOCALES.join('|')}>.md (media belongs in media/${collection}/${key}/)`);
        continue;
      }
      const locale = m[1];
      const source = await readFile(file, 'utf8');
      let parsed;
      try {
        parsed = parseFrontmatter(source);
      } catch (e) {
        error(file, `invalid YAML frontmatter: ${/** @type {Error} */ (e).message.split('\n')[0]}`);
        continue;
      }
      if (!parsed.hasFrontmatter) {
        error(file, 'missing --- frontmatter ---');
        continue;
      }
      const schema = SCHEMAS[/** @type {keyof typeof SCHEMAS} */ (collection)];
      const result = schema.safeParse(parsed.data);
      if (!result.success) {
        for (const issue of result.error.issues) error(file, `frontmatter ${issue.path.join('.') || '(root)'}: ${issue.message}`);
      }
      const data = parsed.data;
      byLocale.set(locale, { collection, key, locale, file, data, body: parsed.body, valid: result.success });
    }
    if (byLocale.size === 0) error(full, 'empty entry folder');
  }
}

// ---------------------------------------------------------------------------------------------
// Pass 2: cross-file rules.
const authorKeys = new Set(entries.get('authors')?.keys() ?? []);
const categoryKeys = new Set(Object.keys(categories ?? {}));
const referencedMedia = new Set();

for (const [collection, byKey] of entries) {
  for (const [key, byLocale] of byKey) {
    const any = [...byLocale.values()][0];
    if (!any) continue;
    const sourceLocale = any.data.sourceLocale;
    const sourceEntry = byLocale.get(sourceLocale);
    if (!sourceEntry) error(any.file, `sourceLocale "${sourceLocale}" has no file index.${sourceLocale}.md`);

    // Locale coverage.
    const listed = missingLocales?.[collection]?.[key]?.locales ?? [];
    for (const locale of LOCALES) {
      if (!byLocale.has(locale) && !listed.includes(locale)) {
        error(path.join(CONTENT_DIR, collection, key), `missing locale ${locale} (add index.${locale}.md or list it in content/missing-locales.yml)`);
      }
      if (byLocale.has(locale) && listed.includes(locale)) {
        warn(missingFile, `${collection}/${key}: ${locale} is listed as missing but index.${locale}.md exists; remove it from the list`);
      }
    }

    const sourceHash = sourceEntry ? bodyHash(sourceEntry.body) : null;
    for (const entry of byLocale.values()) {
      const { data, file, locale } = entry;
      const published = data.draft !== true;
      if (data.translationKey !== undefined && data.translationKey !== key) error(file, `translationKey "${data.translationKey}" must equal the folder name "${key}"`);
      if (data.sourceLocale !== sourceLocale) error(file, `sourceLocale "${data.sourceLocale}" differs from other locales ("${sourceLocale}")`);
      const status = data.translation?.status;
      if (locale === sourceLocale && status && status !== 'source') error(file, 'the sourceLocale file must have translation.status: source');
      if (locale !== sourceLocale && status === 'source') error(file, `translation.status is "source" but sourceLocale is ${sourceLocale}`);
      if (locale !== sourceLocale && sourceHash && data.translation?.sourceHash && data.translation.sourceHash !== sourceHash) {
        warn(file, `translation is stale: source body changed since translation (sourceHash ${data.translation.sourceHash} != ${sourceHash})`);
      }
      if (data.draft === true && !data.draftReason) error(file, 'draft: true needs a draftReason');
      if (data.draft !== true && data.draftReason) warn(file, 'draftReason is set on a published entry; remove it once resolved');
      if (collection === 'articles') {
        if (data.category && categoryKeys.size && !categoryKeys.has(data.category)) error(file, `unknown category "${data.category}" (content/taxonomies/categories.yml)`);
        if (data.author && !authorKeys.has(data.author)) error(file, `unknown author "${data.author}" (content/authors/<key>/)`);
        for (const field of ['date', 'category', 'author', 'image']) {
          if (sourceEntry && entry !== sourceEntry && data[field] !== sourceEntry.data[field]) warn(file, `${field} differs from the source locale file`);
        }
      }
      if (data.image) {
        referencedMedia.add(data.image);
        if (!mediaFileExists(data.image)) error(file, `image ${data.image} does not exist in media/`);
        if (!data.imageAlt) error(file, 'imageAlt is required when image is set');
      }
      if (typeof data.description === 'string' && (data.description.length < 50 || data.description.length > 160)) {
        warn(file, `description is ${data.description.length} characters (aim for 120–160)`);
      }
      if (collection === 'authors') continue;
      checkBody(entry, published);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Media files.
const mediaStats = { files: 0, bytes: 0 };
for (const file of await walk(MEDIA_DIR)) {
  const base = path.basename(file);
  if (base === '.gitkeep') continue;
  const ext = path.extname(file).toLowerCase();
  const urlPath = `/media/${path.relative(MEDIA_DIR, file).split(path.sep).join('/')}`;
  if (!MEDIA_EXTENSIONS.includes(ext)) {
    if (!['.json', '.md'].includes(ext)) error(file, `unsupported media type ${ext} (allowed: ${MEDIA_EXTENSIONS.join(' ')})`);
    continue;
  }
  if (!/^[a-z0-9][a-z0-9/_.-]*$/.test(urlPath.slice(1))) error(file, 'media path must be lowercase ASCII (a-z, 0-9, -, _, .)');
  const { size } = await stat(file);
  mediaStats.files++;
  mediaStats.bytes += size;
  if (size > MEDIA_MAX_BYTES) error(file, `${(size / 1024).toFixed(0)} KB exceeds the 1 MB media budget`);
  else if (size > MEDIA_WARN_BYTES) warn(file, `${(size / 1024).toFixed(0)} KB is over the 400 KB target; re-encode (WebP q≈80, ≤ 2000 px)`);
  if (ext !== '.svg') {
    try {
      const dim = imageSize(await readFile(file));
      if ((dim.width ?? 0) > MEDIA_MAX_DIMENSION || (dim.height ?? 0) > MEDIA_MAX_DIMENSION) {
        warn(file, `${dim.width}x${dim.height} is larger than ${MEDIA_MAX_DIMENSION}px`);
      }
    } catch {
      error(file, 'unreadable image');
    }
  }
  if (!referencedMedia.has(urlPath)) warn(file, 'media file is not referenced by any entry');
}

// ---------------------------------------------------------------------------------------------
// Redirects.
const redirectsFile = path.join(CONTENT_DIR, 'redirects.generated.json');
if (existsSync(redirectsFile)) {
  let json;
  try {
    json = JSON.parse(await readFile(redirectsFile, 'utf8'));
  } catch (e) {
    error(redirectsFile, `invalid JSON: ${/** @type {Error} */ (e).message}`);
  }
  const parsed = json ? redirectsSchema.safeParse(json) : null;
  if (parsed && !parsed.success) for (const issue of parsed.error.issues.slice(0, 20)) error(redirectsFile, `${issue.path.join('.')}: ${issue.message}`);
  if (parsed?.success) {
    const seen = new Set();
    for (const r of parsed.data.redirects) {
      const id = `${r.scope} ${r.from.replace(/\/$/, '')}`;
      if (seen.has(id)) error(redirectsFile, `duplicate redirect source ${id}`);
      seen.add(id);
      if (r.status === 410 && r.to !== null) error(redirectsFile, `${id}: status 410 must have "to": null`);
      if (r.status !== 410 && !r.to) error(redirectsFile, `${id}: missing "to"`);
      if (r.target) {
        const exists = entries.get(r.target.collection)?.has(r.target.key);
        if (!exists && r.target.collection === 'articles') error(redirectsFile, `${id}: target article "${r.target.key}" does not exist`);
        if (!exists && r.target.collection === 'pages') warn(redirectsFile, `${id}: target page "${r.target.key}" does not exist yet`);
        const targetEntry = entries.get(r.target.collection)?.get(r.target.key);
        if (targetEntry && [...targetEntry.values()].every((e) => e.data.draft === true)) {
          warn(redirectsFile, `${id}: target ${r.target.collection}/${r.target.key} is a draft in every locale (the redirect lands on a 404 until it is published)`);
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Report.
const errors = issues.filter((i) => i.level === 'error');
const warnings = issues.filter((i) => i.level === 'warning');
const show = args.quiet ? errors : issues;
const byFile = new Map();
for (const i of show) {
  if (!byFile.has(i.file)) byFile.set(i.file, []);
  byFile.get(i.file).push(i);
}
for (const [file, list] of [...byFile].sort()) {
  console.log(`\n${file}`);
  for (const i of list) console.log(`  ${i.level === 'error' ? '✖ error  ' : '⚠ warning'} ${i.message}`);
}
if (process.env.GITHUB_ACTIONS) {
  for (const i of errors.slice(0, 50)) console.log(`::error file=${i.file}::${i.message.replace(/\n/g, ' ')}`);
}

console.log('\nSummary');
const table = {};
for (const [collection, byKey] of entries) {
  const row = { keys: byKey.size };
  for (const locale of LOCALES) {
    let pub = 0;
    let draft = 0;
    for (const byLocale of byKey.values()) {
      const e = byLocale.get(locale);
      if (!e) continue;
      if (e.data.draft === true) draft++;
      else pub++;
    }
    row[locale] = `${pub}/${draft}`;
  }
  table[collection] = row;
}
console.log('published/draft per locale:');
console.table(table);
console.log(`media: ${mediaStats.files} files, ${(mediaStats.bytes / 1024 / 1024).toFixed(2)} MB`);
console.log(`${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length || (args.strict && warnings.length) ? 1 : 0);

// ---------------------------------------------------------------------------------------------
/** @param {Entry} entry @param {boolean} published */
function checkBody(entry, published) {
  const { file, body } = entry;
  const report = published ? error : warn;
  for (const hit of findPatterns(body, FORBIDDEN_PATTERNS)) report(file, `${hit.message} (body line ${hit.line}): ${hit.excerpt}`);
  for (const hit of findPatterns(`${entry.data.title ?? ''}\n${entry.data.description ?? ''}`, FORBIDDEN_PATTERNS)) {
    report(file, `${hit.message} in title/description`);
  }
  for (const hit of findPatterns(body, SUSPICIOUS_PATTERNS)) warn(file, `${hit.message} (body line ${hit.line}): ${hit.excerpt}`);
  for (const dup of duplicateParagraphs(body)) warn(file, `duplicated paragraph: "${dup}…"`);

  const tree = markdown.parse(body);
  // remark only creates footnote nodes when both sides exist, so match them textually.
  const { refs, defs } = footnotes(body);
  visit(tree, (node) => {
    switch (node.type) {
      case 'heading':
        if (node.depth === 1) warn(file, 'body contains an H1; the title is the H1, start sections at ##');
        break;
      case 'image':
        checkImage(file, node.url, node.alt, report);
        break;
      case 'link':
      case 'definition':
        checkLink(file, node.url, report);
        break;
      case 'html':
        report(file, `raw HTML in Markdown: ${String(node.value).slice(0, 60)}`);
        break;
      default:
    }
  });
  for (const r of refs) if (!defs.has(r)) report(file, `footnote [^${r}] has no definition`);
  for (const d of defs) if (!refs.has(d)) warn(file, `footnote definition [^${d}] is never referenced (it will not render)`);
}

function checkImage(file, url, alt, report) {
  if (/^https?:\/\//i.test(url)) {
    report(file, `external image ${url}: download it into media/ (no hotlinking)`);
    return;
  }
  if (!url.startsWith('/media/')) {
    report(file, `image ${url} must be a /media/... path`);
    return;
  }
  referencedMedia.add(url);
  if (!mediaFileExists(url)) report(file, `image ${url} does not exist in media/`);
  if (!alt || !alt.trim()) warn(file, `image ${url} has no alt text`);
}

function checkLink(file, url, report) {
  if (/^(https?:|mailto:|tel:)/i.test(url)) {
    if (/^http:\/\//i.test(url)) warn(file, `insecure link ${url} (use https)`);
    if (/^https?:\/\/(www\.|cms\.)?curosee\.com/i.test(url)) report(file, `absolute link to our own site ${url}: use a locale-agnostic path like /articles/<key>`);
    return;
  }
  if (url.startsWith('#')) return;
  if (!url.startsWith('/')) {
    report(file, `relative link "${url}": use /articles/<key>, /pages/<key> or an https:// URL`);
    return;
  }
  const clean = url.split(/[?#]/)[0].replace(/\/$/, '') || '/';
  const m = /^\/(articles|pages)\/([^/]+)$/.exec(clean);
  if (m) {
    const target = entries.get(m[1])?.get(m[2]);
    if (!target) {
      if (m[1] === 'pages') warn(file, `link to page ${clean} that does not exist yet`);
      else report(file, `broken internal link ${clean}`);
    } else if ([...target.values()].every((e) => e.data.draft === true)) {
      warn(file, `link to ${clean}, which is a draft in every locale`);
    }
    return;
  }
  if (clean.startsWith('/media/')) {
    if (!mediaFileExists(clean)) report(file, `link to missing media ${clean}`);
    return;
  }
  if (!KNOWN_APP_ROUTES.includes(clean) && !KNOWN_APP_ROUTE_PREFIXES.some((p) => clean.startsWith(p))) {
    warn(file, `link to unknown app route ${clean}`);
  }
}

function mediaFileExists(urlPath) {
  return existsSync(path.join(ROOT, ...urlPath.split('/').filter(Boolean)));
}

async function loadYaml(file, schema, fallback) {
  if (!existsSync(file)) {
    error(file, 'missing file');
    return fallback;
  }
  let data;
  try {
    data = yaml.load(await readFile(file, 'utf8'), { schema: yaml.CORE_SCHEMA }) ?? {};
  } catch (e) {
    error(file, `invalid YAML: ${/** @type {Error} */ (e).message.split('\n')[0]}`);
    return fallback;
  }
  const result = schema.safeParse(data);
  if (!result.success) {
    for (const issue of result.error.issues) error(file, `${issue.path.join('.') || '(root)'}: ${issue.message}`);
    return fallback;
  }
  return result.data;
}

async function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const d of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, d.name);
    if (d.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}
