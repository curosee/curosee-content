#!/usr/bin/env node
// content:check: validates the content repository. Fails (exit 1) on errors; prints warnings.
//
// Checks
// - layout: content/<collection>/<key>/index.<locale>.md, ASCII kebab-case keys, no stray files
// - frontmatter: strict zod schema per collection (scripts/lib/schema.mjs), translationKey == folder,
//   sourceLocale file present and consistent, draft => draftReason, category/author exist
// - locales: every locale present per key, or listed in content/missing-locales.yml
// - body (articles, pages and authors): forbidden residue (chat.openai.com, REF [^n^], control chars, raw HTML,
//   WP markup) is an error in published files and a warning in drafts; footnote refs/defs match; internal links
//   and images resolve; no external images; alt text; duplicate paragraphs; stale translation sourceHash
//   bare URLs in bodies (errors even in drafts) must not end in non-ASCII punctuation or glued non-Latin letters
//   (https://x.org/a؛ text): GFM autolinks swallow them into the href
// - security (errors even in drafts): link schemes other than https:, mailto:, tel:, site paths and #anchors
//   (no http:, javascript:, data:, protocol-relative //host); images only as /media/... paths; dangerous raw HTML
//   (script, iframe, object, embed, style, on*= handlers, javascript: URLs). Other raw HTML outside
//   ALLOWED_HTML_TAGS is an error in published files. Frontmatter text fields (FAQ, credits) get the same checks.
// - pocket aids: strict schema, 8 cards per set, every locale, card text limits, script/typography rules
//   (scripts/lib/pocket-aids.mjs)
// - classroom kits: content/classroom/<key>/index.<locale>.yml and content/guidelines/classroom.yml: strict schema,
//   parts by kind, French source and matching translations, word budgets, claims, no hour or minute figures, words to
//   avoid, phone numbers or gaps to fill in, a review record per kit that is not a draft (scripts/lib/classroom.mjs)
// - media: files under media/ within the budget (warn > 400 KB, fail > 1 MB), allowed extensions, no SVG
//   (by extension or by content)
// - activities: content/activities/<id>/index.<locale>.md strict schema, shared fields identical across locales, all
//   locales present, stale sourceHash, safety rules (materials safe under 3, hazards need a safetyNote and active
//   supervision), no screen or alcohol/pork words, locale typography, catalog balance (scripts/lib/activities.mjs)
// - redirects: content/redirects.generated.json schema, unique sources, targets exist (warn when a target is
//   a draft in every locale)
// - crisis resources: content/guidelines/crisis-resources.yml schema and cross-checks (scripts/lib/crisis.mjs);
//   the generated "help lines by country" section of content/pages/help/ matches the file (npm run help:build)
// - editorial plan: docs/editorial/plan.csv (unique slugs and main queries), every published article is in it, new
//   articles have a passed review record, sources and a link to a tool, course or printable; length by format
//   (scripts/lib/editorial.mjs)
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
  ALLOWED_HTML_TAGS,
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
  MEDIA_PATH_RE,
  MEDIA_WARN_BYTES,
  ROOT,
} from './lib/config.mjs';
import { PLAN_FILE, REVIEWS_DIR, checkEditorial, parsePlan } from './lib/editorial.mjs';
import { parseFrontmatter } from './lib/frontmatter.mjs';
import { bodyHash, textFingerprint } from './lib/hash.mjs';
import { autolinkSwallowedChar, duplicateParagraphs, footnotes } from './lib/lint.mjs';
import { FORBIDDEN_PATTERNS, SUSPICIOUS_PATTERNS, findPatterns } from './lib/patterns.mjs';
import { CRISIS_FILE, loadCrisis, withNumbersSection } from './lib/crisis.mjs';
import { POCKET_AIDS_COLLECTION, checkPocketAids } from './lib/pocket-aids.mjs';
import { CLASSROOM_COLLECTION, checkClassroom } from './lib/classroom.mjs';
import { classifyHtml, unsafeUrlReason, urlScheme } from './lib/safety.mjs';
import { SCHEMAS, categoriesSchema, missingLocalesSchema, redirectsSchema } from './lib/schema.mjs';
import { catalogStats, loadActivities, loadMaterials, validateActivities } from './lib/activities.mjs';

const { values: args } = parseArgs({ options: { strict: { type: 'boolean', default: false }, quiet: { type: 'boolean', default: false } } });

/** @type {{ level: 'error' | 'warning', file: string, message: string }[]} */
const issues = [];
const error = (file, message) => issues.push({ level: 'error', file: rel(file), message });
const warn = (file, message) => issues.push({ level: 'warning', file: rel(file), message });
const rel = (file) => (path.isAbsolute(file) ? path.relative(ROOT, file) : file);

const markdown = unified().use(remarkParse).use(remarkGfm);

/** image-size types accepted under media/ (avif is reported as heif by some versions). */
const RASTER_TYPES = new Set(['webp', 'avif', 'heif', 'jpg', 'png', 'gif']);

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
      checkBody(entry, published);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Pocket aids (printable card sets).
const pocketAids = await checkPocketAids(CONTENT_DIR, { error, warn });

// ---------------------------------------------------------------------------------------------
// Classroom kits and their claims list: scripts/lib/classroom.mjs.
for (const i of await checkClassroom(ROOT)) (i.level === 'error' ? error : warn)(i.file, i.message);
const classroomKits = await listClassroomKits();

// ---------------------------------------------------------------------------------------------
// Media files.
const mediaStats = { files: 0, bytes: 0 };
for (const file of await walk(MEDIA_DIR)) {
  const base = path.basename(file);
  if (base === '.gitkeep') continue;
  const ext = path.extname(file).toLowerCase();
  const urlPath = `/media/${path.relative(MEDIA_DIR, file).split(path.sep).join('/')}`;
  if (ext === '.svg' || ext === '.svgz') {
    error(file, 'SVG is not allowed in media/ (it can carry scripts); convert it to WebP or PNG');
    continue;
  }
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
  try {
    const dim = imageSize(await readFile(file));
    // Sniff the real format: an SVG (or anything else) renamed to .png must not pass.
    if (!RASTER_TYPES.has(String(dim.type))) error(file, `file content is ${dim.type ?? 'unknown'}, not a raster image (no SVG)`);
    else if ((dim.width ?? 0) > MEDIA_MAX_DIMENSION || (dim.height ?? 0) > MEDIA_MAX_DIMENSION) {
      warn(file, `${dim.width}x${dim.height} is larger than ${MEDIA_MAX_DIMENSION}px`);
    }
  } catch {
    error(file, 'unreadable image');
  }
  if (!referencedMedia.has(urlPath)) warn(file, 'media file is not referenced by any entry');
}

// ---------------------------------------------------------------------------------------------
// Offline activities (content/activities, content/taxonomies/materials.yml): scripts/lib/activities.mjs.
const activitiesDir = path.join(CONTENT_DIR, 'activities');
let activityReport = null;
if (existsSync(activitiesDir)) {
  const materialsFile = path.join(CONTENT_DIR, 'taxonomies', 'materials.yml');
  const loaded = await loadActivities(CONTENT_DIR);
  const mats = loaded.entries.size ? await loadMaterials(materialsFile) : { materials: null, issues: [] };
  const found = [...loaded.issues, ...mats.issues];
  if (loaded.entries.size) found.push(...validateActivities({ entries: loaded.entries, materials: mats.materials, materialsFile, activitiesDir }));
  for (const i of found) (i.level === 'error' ? error : warn)(i.file, i.message);
  if (loaded.entries.size) activityReport = catalogStats(loaded.entries);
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
// Crisis resources and the help page.
const crisis = await loadCrisis();
if (crisis) {
  for (const p of crisis.problems) (p.level === 'error' ? error : warn)(CRISIS_FILE, p.message);
  for (const [locale, entry] of crisis.data ? (entries.get('pages')?.get('help') ?? []) : []) {
    const next = withNumbersSection(entry.body, crisis.data, locale);
    if (next === null) error(entry.file, `missing heading "## ${crisis.data.labels.numbersHeading[locale]}" (generated from crisis-resources.yml)`);
    else if (next.trim() !== entry.body.trim()) error(entry.file, 'help lines are out of date with content/guidelines/crisis-resources.yml: run npm run help:build');
  }
}

// ---------------------------------------------------------------------------------------------
// Editorial plan and review records (docs/editorial): scripts/lib/editorial.mjs.
const planFile = path.join(ROOT, PLAN_FILE);
if (!existsSync(planFile)) error(planFile, 'missing file');
else {
  let plan = null;
  try {
    plan = parsePlan(await readFile(planFile, 'utf8'));
  } catch (e) {
    error(planFile, /** @type {Error} */ (e).message);
  }
  if (plan) {
    const articles = [...(entries.get('articles')?.values() ?? [])].flatMap((byLocale) =>
      [...byLocale.values()].map(({ key, locale, file, body, data }) => ({
        key,
        locale,
        file,
        body,
        sourceLocale: data.sourceLocale,
        published: data.draft !== true,
        fingerprint: textFingerprint(data, body),
      })),
    );
    /** @type {Record<string, string>} */
    const reviews = {};
    for (const { slug } of plan) {
      const file = path.join(ROOT, REVIEWS_DIR, `${slug}.md`);
      if (KEY_RE.test(slug) && existsSync(file)) reviews[slug] = await readFile(file, 'utf8');
    }
    for (const i of checkEditorial({ plan, articles, reviews })) (i.level === 'error' ? error : warn)(i.file, i.message);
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
if (pocketAids.size) {
  const row = { keys: pocketAids.size };
  for (const locale of LOCALES) {
    const sets = [...pocketAids.values()].flatMap((byLocale) => byLocale.get(locale) ?? []);
    const drafts = sets.filter((set) => set.draft === true).length;
    row[locale] = `${sets.length - drafts}/${drafts}`;
  }
  table[POCKET_AIDS_COLLECTION] = row;
}
if (classroomKits.size) {
  const row = { keys: classroomKits.size };
  for (const locale of LOCALES) {
    const kits = [...classroomKits.values()].flatMap((byLocale) => byLocale.get(locale) ?? []);
    const drafts = kits.filter((kit) => kit.draft === true).length;
    row[locale] = `${kits.length - drafts}/${drafts}`;
  }
  table[CLASSROOM_COLLECTION] = row;
}
console.log('published/draft per locale:');
console.table(table);
if (activityReport) {
  const { total, ...facets } = activityReport;
  console.log(`activities: ${total} published`);
  for (const [facet, counts] of Object.entries(facets)) console.log(`  ${facet}: ${Object.entries(counts).map(([k, n]) => `${k} ${n}`).join(', ')}`);
}
console.log(`media: ${mediaStats.files} files, ${(mediaStats.bytes / 1024 / 1024).toFixed(2)} MB`);
console.log(`${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length || (args.strict && warnings.length) ? 1 : 0);

// ---------------------------------------------------------------------------------------------
/** @param {Entry} entry @param {boolean} published */
function checkBody(entry, published) {
  const { file, body, data } = entry;
  const report = published ? error : warn;
  for (const hit of findPatterns(body, FORBIDDEN_PATTERNS)) report(file, `${hit.message} (body line ${hit.line}): ${hit.excerpt}`);
  const heading = [data.title, data.description, data.name, data.role, data.seo?.title].filter((v) => typeof v === 'string').join('\n');
  for (const hit of findPatterns(heading, FORBIDDEN_PATTERNS)) report(file, `${hit.message} in title/description/name`);
  for (const hit of findPatterns(body, SUSPICIOUS_PATTERNS)) warn(file, `${hit.message} (body line ${hit.line}): ${hit.excerpt}`);
  for (const dup of duplicateParagraphs(body)) warn(file, `duplicated paragraph: "${dup}…"`);

  checkMarkdown(file, body, 'body', report, true);
  // Frontmatter strings the app may render as Markdown get the same link/image/HTML rules.
  const extra = [
    ['imageAlt', data.imageAlt],
    ['imageCredit', data.imageCredit],
    ...(Array.isArray(data.faq) ? data.faq.flatMap((f, i) => [[`faq.${i}.q`, f?.q], [`faq.${i}.a`, f?.a]]) : []),
  ];
  for (const [field, text] of extra) {
    if (typeof text !== 'string') continue;
    for (const hit of findPatterns(text, FORBIDDEN_PATTERNS)) report(file, `${hit.message} in ${field}`);
    checkMarkdown(file, text, field, report, false);
  }

  // remark only creates footnote nodes when both sides exist, so match them textually.
  const { refs, defs } = footnotes(body);
  for (const r of refs) if (!defs.has(r)) report(file, `footnote [^${r}] has no definition`);
  for (const d of defs) if (!refs.has(d)) warn(file, `footnote definition [^${d}] is never referenced (it will not render)`);
}

/**
 * Link, image and raw HTML rules for a Markdown string.
 * @param {string} file @param {string} text @param {string} where @param {typeof error} report @param {boolean} isBody
 */
function checkMarkdown(file, text, where, report, isBody) {
  const at = (node) => (isBody ? ` (body line ${node.position?.start.line ?? '?'})` : ` in ${where}`);
  const tree = markdown.parse(text);
  // Reference-style images (![alt][ref]) carry no URL themselves: resolve them through the
  // definitions. CommonMark: the first definition of a (normalized) label wins.
  /** @type {Map<string, string>} */
  const definitions = new Map();
  visit(tree, 'definition', (node) => {
    const id = normalizeLabel(node.identifier ?? node.label ?? '');
    if (!definitions.has(id)) definitions.set(id, node.url);
  });
  visit(tree, (node, _index, parent) => {
    switch (node.type) {
      case 'heading':
        if (isBody && node.depth === 1) warn(file, 'body contains an H1; the title is the H1, start sections at ##');
        break;
      case 'image':
        checkImage(file, node.url, node.alt, report, at(node));
        break;
      case 'imageReference': {
        const url = definitions.get(normalizeLabel(node.identifier ?? node.label ?? ''));
        if (url === undefined) report(file, `image reference [${node.label ?? node.identifier}]${at(node)} has no definition`);
        else checkImage(file, url, node.alt, report, at(node));
        break;
      }
      case 'link':
      case 'definition':
        checkLink(file, node.url, report, at(node));
        // Only bodies are compiled as Markdown by the app; FAQ, alt text and credits are plain text.
        if (node.type === 'link' && isBody) checkBareUrl(file, text, node, at(node.position ? node : (parent ?? node)));
        break;
      case 'html':
        checkHtml(file, String(node.value), report, at(node));
        break;
      default:
    }
  });
}

/**
 * A bare URL (GFM autolink literal, not [text](url) or <url>) swallows non-ASCII punctuation
 * glued to its end into the href (scripts/lib/lint.mjs). An error even in drafts: the link is broken.
 * Links GFM finds inside text nodes (www. after «, a URL after an unbalanced [) have no position:
 * their text child is the URL as written.
 * @param {string} file @param {string} text @param {any} node @param {string} where
 */
function checkBareUrl(file, text, node, where) {
  const { start, end } = node.position ?? {};
  let source;
  if (start?.offset !== undefined && end?.offset !== undefined) {
    source = text.slice(start.offset, end.offset);
    if (source.startsWith('[') || source.startsWith('<')) return;
  } else source = node.children?.[0]?.type === 'text' ? String(node.children[0].value) : String(node.url);
  const found = autolinkSwallowedChar(source);
  if (found === null) return;
  const code = `U+${found.char.codePointAt(0)?.toString(16).toUpperCase().padStart(4, '0')}`;
  const shown = source.length > 80 ? `${source.slice(0, 40)}…${source.slice(-40)}` : source;
  const fix = {
    angle: 'write <url>, e.g. «<https://…>»',
    https: 'add https:// and write <https://…> (<www…> is not a link)',
    space: 'add a space before it, or write <url>',
  }[found.fix];
  error(file, `bare URL ${shown}${where} swallows "${found.char}" (${code}) into the link: ${fix}`);
}

/** Normalize a link/image reference label the way CommonMark matches them (case-fold, collapse whitespace). */
function normalizeLabel(label) {
  return String(label).replace(/[\t\n\r ]+/g, ' ').trim().toLowerCase().toUpperCase();
}

/** Security rules shared by links and images (errors even in drafts). Returns true when the URL was rejected. */
function rejectUnsafeUrl(file, url, kind, where) {
  const reason = unsafeUrlReason(url);
  if (reason) error(file, `${kind} ${url.slice(0, 80)}${where}: ${reason}`);
  return Boolean(reason);
}

function checkImage(file, url, alt, report, where = '') {
  if (rejectUnsafeUrl(file, url, 'image', where)) return;
  if (/^https:/i.test(url)) {
    report(file, `external image ${url}${where}: download it into media/ (no hotlinking)`);
    return;
  }
  if (!MEDIA_PATH_RE.test(url)) {
    error(file, `image ${url}${where} must be a /media/... path to a .webp/.avif/.jpg/.png/.gif file (no SVG)`);
    return;
  }
  referencedMedia.add(url);
  if (!mediaFileExists(url)) report(file, `image ${url} does not exist in media/`);
  if (!alt || !alt.trim()) warn(file, `image ${url} has no alt text`);
}

function checkLink(file, url, report, where = '') {
  if (rejectUnsafeUrl(file, url, 'link', where)) return;
  if (urlScheme(url)) {
    if (/^https:\/\/(www\.|cms\.)?curosee\.com/i.test(url)) report(file, `absolute link to our own site ${url}: use a locale-agnostic path like /articles/<key>`);
    return;
  }
  if (url.startsWith('#')) return;
  if (!url.startsWith('/')) {
    report(file, `relative link "${url}": use /articles/<key>, /pages/<key> or an https:// URL`);
    return;
  }
  const clean = url.split(/[?#]/)[0].replace(/\/$/, '') || '/';
  if (clean.split('/').some((seg) => seg === '..' || seg === '.')) {
    error(file, `link ${url}${where}: path must not contain . or .. segments`);
    return;
  }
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

/**
 * Raw HTML in Markdown: only attribute-less ALLOWED_HTML_TAGS pass; script-capable markup is an error even in drafts.
 * @param {string} file @param {string} html @param {typeof error} report @param {string} where
 */
function checkHtml(file, html, report, where) {
  const excerpt = html.replace(/\s+/g, ' ').slice(0, 60);
  const problem = classifyHtml(html);
  if (problem?.level === 'dangerous') error(file, `dangerous raw HTML (${problem.reason})${where}: ${excerpt}`);
  else if (problem) {
    const list = ALLOWED_HTML_TAGS.length ? ` (allowed: ${ALLOWED_HTML_TAGS.join(', ')} without attributes)` : '';
    report(file, `raw HTML in Markdown${where}: ${excerpt}; use Markdown${list}`);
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

/** Classroom kits for the summary: key → locale → { draft }. */
async function listClassroomKits() {
  const dir = path.join(CONTENT_DIR, CLASSROOM_COLLECTION);
  /** @type {Map<string, Map<string, { draft: boolean }>>} */
  const kits = new Map();
  if (!existsSync(dir)) return kits;
  for (const d of await readdir(dir, { withFileTypes: true })) {
    if (!d.isDirectory() || d.name.startsWith('.')) continue;
    const byLocale = new Map();
    for (const f of await readdir(path.join(dir, d.name))) {
      const m = /^index\.([a-z]{2})\.yml$/.exec(f);
      if (!m) continue;
      let data = null;
      try {
        data = yaml.load(await readFile(path.join(dir, d.name, f), 'utf8'), { schema: yaml.CORE_SCHEMA });
      } catch {
        // reported by checkClassroom
      }
      byLocale.set(m[1], { draft: data?.draft === true });
    }
    kits.set(d.name, byLocale);
  }
  return kits;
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
