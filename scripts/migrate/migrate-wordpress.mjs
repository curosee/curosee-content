#!/usr/bin/env node
// One-off migration: WordPress-backed cache tables (Supabase public.articles_cache / pages_cache)
// → content/articles/<key>/index.<locale>.md, media/articles/<key>/*.webp, content/redirects.generated.json.
//
// Input (exported by scripts/migrate/export-db.sh into .tmp/):
//   articles.json  rows of public.articles_cache (77 posts × 5 locales)
//   pages.json     rows of public.pages_cache
//   wp-posts.json  WP REST /wp/v2/posts?_fields=id,slug,link (real permalinks, optional)
//
// Usage: node scripts/migrate/migrate-wordpress.mjs [--input .tmp] [--skip-media]
// Kept for reference only, do not re-run: it deletes content/articles and overwrites
// content/redirects.generated.json, and both have been edited since (articles rewritten, renamed
// and deleted).
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import yaml from 'js-yaml';
import { CONTENT_DIR, LOCALES, MEDIA_DIR, ROOT } from '../lib/config.mjs';
import { stringifyFrontmatter } from '../lib/frontmatter.mjs';
import { bodyHash } from '../lib/hash.mjs';
import { FORBIDDEN_PATTERNS, findPatterns } from '../lib/patterns.mjs';
import { convertHtml, fixControlChars, htmlToText, normalizeSpace, preClean } from './clean-html.mjs';
import domino from '@mixmark-io/domino';
import { duplicateParagraphs } from '../lib/lint.mjs';
import { download, mediaStem, toWebp, unsplashCredit, wpOriginalUrl } from './media.mjs';
import {
  ARTICLE_DRAFT_REASONS,
  ARTICLE_NOTES,
  CATEGORY_BY_PERMALINK,
  CATEGORY_BY_WP_ID,
  DUPLICATE_OF,
  KEY_OVERRIDES,
  LOCALE_DRAFT_REASONS,
} from './editorial-flags.mjs';

const { values: args } = parseArgs({
  options: { input: { type: 'string', default: '.tmp' }, 'skip-media': { type: 'boolean', default: false } },
});
const INPUT = path.resolve(ROOT, args.input);
const CACHE = path.join(INPUT, 'media-cache');
const APP_ORIGIN = 'https://curosee.com';
/** French function words that are not also common Spanish/English words (untranslated-text heuristic). */
const FRENCH_MARKERS = new Set(
  'des est dans une pour avec sont leur leurs aux du qui sur pas ces cette ils elles nous vous être écrans enfants très où peut'.split(' '),
);

const readJson = async (file) => JSON.parse(await readFile(path.join(INPUT, file), 'utf8'));
const articles = /** @type {any[]} */ (await readJson('articles.json'));
const pages = /** @type {any[]} */ (await readJson('pages.json'));
const wpPosts = existsSync(path.join(INPUT, 'wp-posts.json')) ? /** @type {any[]} */ (await readJson('wp-posts.json')) : [];
const permalinkById = new Map(wpPosts.map((p) => [p.id, p.link]));

/** Verified 2026-12-10 via the WP 301s (cms.md / content.md "legacy slugs"). */
const LEGACY_SLUGS = {
  'ecrans-5': 923,
  'ecrans-6': 939,
  'ecrans-7': 946,
  'ecrans-8': 957,
  'ecrans-9': 964,
  'ecrans-10': 973,
  'les-ecrans-4': 932,
  'reseaux-sociaux-2': 915,
};

// ---------------------------------------------------------------------------------------------
// Group rows per post and assign keys.
/** @type {Map<number, any[]>} */
const posts = new Map();
for (const row of articles) {
  if (!posts.has(row.wp_id)) posts.set(row.wp_id, []);
  posts.get(row.wp_id).push(row);
}
/** @type {Map<number, string>} */
const keyById = new Map();
/** @type {Map<string, string>} old slug (decoded, lowercase) → key */
const keyBySlug = new Map();
for (const [id, rows] of posts) {
  const slug = rows[0].slug;
  const key = KEY_OVERRIDES[id] ?? slug;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key)) throw new Error(`post ${id}: slug "${slug}" is not an ASCII key; add KEY_OVERRIDES`);
  keyById.set(id, key);
  keyBySlug.set(safeDecode(slug).toLowerCase(), key);
  keyBySlug.set(slug.toLowerCase(), key);
}
for (const [legacy, id] of Object.entries(LEGACY_SLUGS)) keyBySlug.set(legacy, /** @type {string} */ (keyById.get(id)));
const liveKeys = new Set(keyById.values());
for (const [id, survivor] of Object.entries(DUPLICATE_OF)) {
  if (!keyById.has(Number(id))) throw new Error(`DUPLICATE_OF: post ${id} does not exist`);
  if (!liveKeys.has(survivor)) throw new Error(`DUPLICATE_OF: survivor "${survivor}" of post ${id} does not exist`);
}
/** Where a post's old URLs should land: the survivor for duplicates, otherwise the post itself. */
const redirectKey = (/** @type {number} */ id) => DUPLICATE_OF[/** @type {keyof typeof DUPLICATE_OF} */ (id)] ?? /** @type {string} */ (keyById.get(id));
// In-body links to a duplicate's old slug point at the survivor too.
for (const [slug, key] of keyBySlug) {
  const id = [...keyById].find(([, k]) => k === key)?.[0];
  if (id !== undefined && DUPLICATE_OF[/** @type {keyof typeof DUPLICATE_OF} */ (id)]) keyBySlug.set(slug, redirectKey(id));
}
/** @type {Map<string, string[]>} key → old encoded-slug paths that redirect to it (frontmatter aliases) */
const aliasesByKey = new Map();
for (const [id, rows] of posts) {
  if (!KEY_OVERRIDES[id]) continue;
  const slug = rows[0].slug;
  const to = redirectKey(id);
  aliasesByKey.set(to, unique([...(aliasesByKey.get(to) ?? []), `/articles/${slug.toLowerCase()}`, `/articles/${safeDecode(slug)}`]));
}

// ---------------------------------------------------------------------------------------------
// Link and image resolution.
function resolveLink(href) {
  let url;
  try {
    url = new URL(href, 'https://cms.curosee.com/');
  } catch {
    return null;
  }
  if (/^(chat\.openai\.com|chatgpt\.com)$/i.test(url.hostname)) return null;
  if (/^(www\.|cms\.)?curosee\.com$/i.test(url.hostname)) {
    const parts = url.pathname.split('/').filter(Boolean).map(safeDecode);
    if (parts[0] === 'articles' && parts.length >= 2) {
      const key = keyBySlug.get(parts[parts.length - 1].toLowerCase());
      if (key) return `/articles/${key}`;
    }
    if (parts[0] === 'contact') return '/contact';
    if (parts.length === 0) return '/';
    if (url.pathname.startsWith('/wp-content/')) return null;
    return url.pathname.replace(/\/$/, '');
  }
  if (/^dx\.doi\.org$/i.test(url.hostname)) return `https://doi.org${url.pathname}${url.search}`;
  if (!/^https?:$/.test(url.protocol) && url.protocol !== 'mailto:') return null;
  return href.trim();
}

/** Per key: source URL → { file, stem, kind } */
/** @type {Map<string, Map<string, { name: string, sources: Set<string> }>>} */
const mediaPlan = new Map();
/** Image hosts we self-host; anything else (e.g. the MDPI journal figure) is dropped and flagged. */
const ALLOWED_IMAGE_HOSTS = /^(cms\.curosee\.com|neuroncdn\.com)$/i;

function planImage(key, src, preferredName) {
  let url;
  try {
    url = new URL(src);
  } catch {
    return null;
  }
  if (!ALLOWED_IMAGE_HOSTS.test(url.hostname)) return null;
  const original = wpOriginalUrl(url.toString());
  if (!mediaPlan.has(key)) mediaPlan.set(key, new Map());
  const plan = /** @type {Map<string, { name: string, sources: Set<string> }>} */ (mediaPlan.get(key));
  let entry = plan.get(original);
  if (!entry) {
    const isWp = /curosee\.com$/i.test(url.hostname);
    let name = preferredName ?? (isWp ? mediaStem(original) : `image-${url.pathname.split('/').pop()?.slice(0, 8)}`);
    const taken = new Set([...plan.values()].map((e) => e.name));
    for (let i = 2; taken.has(name); i++) name = `${preferredName ?? name}-${i}`;
    entry = { name, sources: new Set() };
    plan.set(original, entry);
  }
  entry.sources.add(url.toString());
  return `/media/articles/${key}/${entry.name}.webp`;
}

// ---------------------------------------------------------------------------------------------
// Pass 1: plan media (featured + inline) so files can be downloaded before writing Markdown.
for (const [id, rows] of posts) {
  const key = /** @type {string} */ (keyById.get(id));
  const source = rows.find((r) => r.is_source) ?? rows[0];
  if (source.featured_image) planImage(key, source.featured_image, 'cover');
  for (const row of rows) convertHtml(row.content, { resolveImage: (src) => planImage(key, src), resolveLink });
}

/** @type {Map<string, { bytes: number, width: number, height: number, source: string, originalBytes: number }>} */
const mediaResult = new Map();
/** @type {string[]} */
const mediaFailures = [];
if (!args['skip-media']) {
  await rm(path.join(MEDIA_DIR, 'articles'), { recursive: true, force: true });
  let n = 0;
  const total = [...mediaPlan.values()].reduce((s, m) => s + m.size, 0);
  for (const [key, plan] of mediaPlan) {
    for (const [original, entry] of plan) {
      n++;
      const candidates = [original, ...entry.sources];
      let file = null;
      let used = null;
      for (const c of candidates) {
        file = await download(c, CACHE);
        if (file) {
          used = c;
          break;
        }
      }
      const rel = `/media/articles/${key}/${entry.name}.webp`;
      if (!file || !used) {
        mediaFailures.push(`${rel} ← ${original}`);
        continue;
      }
      const info = await toWebp(file, path.join(ROOT, rel));
      mediaResult.set(rel, { ...info, source: used });
      process.stdout.write(`\rmedia ${n}/${total}`);
    }
  }
  process.stdout.write('\n');
}
const mediaExists = (rel) => args['skip-media'] || mediaResult.has(rel);

// ---------------------------------------------------------------------------------------------
// Pass 2: write articles.
await rm(path.join(CONTENT_DIR, 'articles'), { recursive: true, force: true });
const report = { generatedAt: new Date().toISOString(), articles: /** @type {any[]} */ ([]), pages: /** @type {any[]} */ ([]), media: {} };

for (const [id, rows] of posts) {
  const key = /** @type {string} */ (keyById.get(id));
  const source = rows.find((r) => r.is_source) ?? rows[0];
  const sourceLocale = source.source_language;
  const permalink = permalinkById.get(id);
  const category = primaryCategory(source, permalink);
  const cover = source.featured_image ? planImage(key, source.featured_image, 'cover') : null;
  const coverOk = cover && mediaExists(cover) ? cover : null;
  const aliases = aliasesByKey.get(key);

  /** @type {Record<string, { body: string, flags: string[], fixes: string[], row: any }>} */
  const converted = {};
  for (const row of rows) {
    const out = convertHtml(row.content, {
      resolveImage: (src) => {
        const rel = planImage(key, src);
        return rel && mediaExists(rel) ? rel : null;
      },
      resolveLink,
      locale: row.language,
    });
    converted[row.language] = { body: out.markdown, flags: out.flags, fixes: out.fixes, row };
  }
  const sourceBody = converted[sourceLocale]?.body ?? '';
  const srcHash = bodyHash(sourceBody);
  const entry = { key, wpId: id, sourceLocale, category, permalink, locales: /** @type {Record<string, any>} */ ({}), notes: ARTICLE_NOTES[id] };

  for (const locale of LOCALES) {
    const c = converted[locale];
    if (!c) continue;
    const reasons = [];
    if (ARTICLE_DRAFT_REASONS[id]) reasons.push(ARTICLE_DRAFT_REASONS[id]);
    if (LOCALE_DRAFT_REASONS[`${id}:${locale}`]) reasons.push(LOCALE_DRAFT_REASONS[`${id}:${locale}`]);
    const citationFlags = c.flags.filter((f) => /citation|reference list/.test(f));
    if (citationFlags.length) reasons.push(`unresolved citations: ${citationFlags.join('; ')}`);
    const residue = findPatterns(c.body, FORBIDDEN_PATTERNS);
    if (residue.length) reasons.push(`residue left after cleaning: ${unique(residue.map((r) => r.id)).join(', ')}`);
    const mix = languageMix(c.body, locale);
    if (mix) reasons.push(mix);
    const dups = duplicateParagraphs(c.body);
    if (dups.length) reasons.push(`${dups.length} duplicated paragraph(s) (paste error)`);
    const kept = wordCount(c.body.replace(/\]\([^)]*\)/g, ']')) / Math.max(1, wordCount(htmlText(c.row.content).replace(/REF|Ref/g, '')));
    if (kept < 0.95) reasons.push(`possible content loss in conversion (${Math.round(kept * 100)}% of words kept)`);

    const title = fixControlChars(htmlToText(c.row.title));
    const data = {
      translationKey: key,
      title,
      description: buildDescription(c.row.excerpt, c.body),
      date: String(source.published_at).slice(0, 10),
      author: 'curosee-team',
      category,
      image: coverOk ?? undefined,
      imageAlt: coverOk ? title : undefined,
      imageCredit: coverOk ? unsplashCredit(wpOriginalUrl(source.featured_image)) : undefined,
      sourceLocale,
      translation: locale === sourceLocale ? { status: 'source' } : { status: 'machine', sourceHash: srcHash },
      draft: reasons.length > 0,
      draftReason: reasons.length ? reasons.join('; ') : undefined,
      aliases,
      legacy: { wpId: id, wpSlug: source.slug !== key ? safeDecode(source.slug) : undefined, wpUrl: permalink },
    };
    const file = path.join(CONTENT_DIR, 'articles', key, `index.${locale}.md`);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, stringifyFrontmatter(data, c.body));
    entry.locales[locale] = { draft: data.draft, reasons, flags: c.flags.filter((f) => !citationFlags.includes(f)), fixes: c.fixes };
  }
  report.articles.push(entry);
}

// ---------------------------------------------------------------------------------------------
// Pages: only "about" has real content in WP (French text in all 5 rows). Legal pages are empty in WP
// and are written from scratch (TASK-022); contact/loginpress/front-page/articles are app routes.
await rm(path.join(CONTENT_DIR, 'pages', 'about'), { recursive: true, force: true });
const aboutFr = pages.find((p) => p.slug === 'about' && p.language === 'fr');
if (aboutFr) {
  const out = convertHtml(aboutFr.content, { resolveImage: () => null, resolveLink, locale: 'fr' });
  const data = {
    translationKey: 'about',
    title: htmlToText(aboutFr.title),
    description: buildDescription(aboutFr.excerpt, out.markdown),
    sourceLocale: 'fr',
    translation: { status: 'source' },
    draft: true,
    draftReason:
      'migrated WordPress About text (French only, identical in all WP locales); fear-framed mission statement; to be rewritten in 5 locales by TASK-022',
    legacy: { wpId: aboutFr.wp_id, wpUrl: 'https://cms.curosee.com/about/' },
  };
  const file = path.join(CONTENT_DIR, 'pages', 'about', 'index.fr.md');
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, stringifyFrontmatter(data, out.markdown));
  report.pages.push({ key: 'about', locales: ['fr'], draft: true, flags: out.flags, fixes: out.fixes });
}
const skippedPages = [...new Set(pages.map((p) => p.slug))].filter((s) => s !== 'about');
report.pages.push({ skipped: skippedPages, reason: 'empty in WordPress (legal pages), a form (contact) or an app route (front page, articles, loginpress)' });

await writeFile(
  path.join(CONTENT_DIR, 'missing-locales.yml'),
  `# Translations known to be missing. content:check fails when a locale file is missing and not listed here.\n${yaml.dump(
    {
      pages: {
        about: { locales: ['en', 'es', 'ar', 'fa'], reason: 'WordPress only had the French text; the page is rewritten in 5 locales by TASK-022' },
      },
    },
    { lineWidth: -1 },
  )}`,
);

// ---------------------------------------------------------------------------------------------
// Redirect map.
/** @type {any[]} */
const redirects = [];
const add = (r) => redirects.push(r);
for (const [id, rows] of posts) {
  const key = redirectKey(id);
  const source = rows.find((r) => r.is_source) ?? rows[0];
  const target = { collection: 'articles', key };
  const permalink = permalinkById.get(id);
  if (permalink) {
    const p = new URL(permalink).pathname;
    add({ scope: 'cms-host', from: p, to: `${APP_ORIGIN}/${source.source_language}/articles/${key}`, status: 301, target, source: 'wp-permalink' });
    add({ scope: 'app', from: p.replace(/\/$/, ''), to: `/articles/${key}`, status: 301, target, source: 'wp-permalink' });
  }
  if (KEY_OVERRIDES[id]) {
    for (const from of unique([`/articles/${source.slug.toLowerCase()}`, `/articles/${safeDecode(source.slug)}`])) {
      add({ scope: 'app', from, to: `/articles/${key}`, status: 301, target, source: 'encoded-slug' });
    }
  }
}
for (const [legacy, id] of Object.entries(LEGACY_SLUGS)) {
  const key = /** @type {string} */ (keyById.get(id));
  const source = (posts.get(id) ?? [])[0];
  const target = { collection: 'articles', key };
  for (const cat of ['non-classifiee', 'screen-exposure']) {
    const from = `/articles/${cat}/${legacy}/`;
    add({ scope: 'cms-host', from, to: `${APP_ORIGIN}/${source.source_language}/articles/${key}`, status: 301, target, source: 'wp-legacy-slug' });
    add({ scope: 'app', from: from.replace(/\/$/, ''), to: `/articles/${key}`, status: 301, target, source: 'wp-legacy-slug' });
  }
}
const PAGE_MAP = [
  // [WP slug, new app path, target page key or null]
  ['about', '/pages/about', 'about'],
  ['privacy-policy', '/pages/privacy', 'privacy'],
  ['terms-of-service', '/pages/terms', 'terms'],
  ['cookie-policy', '/pages/cookie', 'cookie'],
  ['contact', '/contact', null],
  ['articles', '/articles', null],
  ['ecrans-bien-etre', '/', null],
];
for (const [slug, to, pageKey] of PAGE_MAP) {
  const target = pageKey ? { collection: 'pages', key: pageKey } : undefined;
  if (slug !== 'ecrans-bien-etre') add({ scope: 'cms-host', from: `/${slug}/`, to: `${APP_ORIGIN}/fr${to === '/' ? '' : to}`, status: 301, target, source: 'wp-page' });
  if (`/pages/${slug}` !== to) add({ scope: 'app', from: `/pages/${slug}`, to, status: 301, target, source: 'page-alias' });
}
add({ scope: 'cms-host', from: '/loginpress/', to: null, status: 410, source: 'wp-page' });
add({ scope: 'app', from: '/pages/loginpress', to: null, status: 410, source: 'page-alias' });
// Old Bolt/Vite SPA on curosee.com (routes from its bundle, content.md section 5).
for (const [slug, to, pageKey] of [
  ['about', '/pages/about', 'about'],
  ['privacy', '/pages/privacy', 'privacy'],
  ['privacy-policy', '/pages/privacy', 'privacy'],
  ['terms', '/pages/terms', 'terms'],
  ['terms-of-service', '/pages/terms', 'terms'],
  ['cookie', '/pages/cookie', 'cookie'],
  ['cookie-policy', '/pages/cookie', 'cookie'],
  ['contact', '/contact', null],
]) {
  add({ scope: 'app', from: `/page/${slug}`, to, status: 301, target: pageKey ? { collection: 'pages', key: pageKey } : undefined, source: 'spa-route' });
}
add({ scope: 'app', from: '/page/*', to: '/', status: 301, source: 'spa-route' });
add({ scope: 'app', from: '/training', to: '/courses', status: 301, source: 'spa-route' });
add({ scope: 'app', from: '/training/*', to: '/courses', status: 301, source: 'spa-route' });
add({ scope: 'app', from: '/tools/screen-time-calculator', to: '/tools/screen-time', status: 301, source: 'spa-route' });
// WP uploads that we migrated → their new self-hosted file (keeps image search/backlinks).
const mediaRedirects = new Map();
for (const [key, plan] of mediaPlan) {
  for (const [original, entry] of plan) {
    const rel = `/media/articles/${key}/${entry.name}.webp`;
    if (!mediaExists(rel)) continue;
    for (const u of [original, ...entry.sources]) {
      const url = new URL(u);
      if (!/curosee\.com$/i.test(url.hostname) || mediaRedirects.has(url.pathname)) continue;
      mediaRedirects.set(url.pathname, rel);
    }
  }
}
for (const [from, rel] of [...mediaRedirects].sort()) add({ scope: 'cms-host', from, to: `${APP_ORIGIN}${rel}`, status: 301, source: 'wp-media' });
add({ scope: 'cms-host', from: '/*', to: `${APP_ORIGIN}/fr`, status: 301, source: 'catch-all' });

await writeFile(
  path.join(CONTENT_DIR, 'redirects.generated.json'),
  `${JSON.stringify(
    {
      $comment:
        'Generated by scripts/migrate/migrate-wordpress.mjs. scope "app": locale-agnostic paths on curosee.com, match with or without a /<locale> prefix and with or without a trailing slash; "to" gets the request locale (default en). scope "cms-host": paths on cms.curosee.com, "to" is absolute. "*" at the end of "from" matches the rest of the path. Exact entries win over wildcard entries.',
      redirects,
    },
    null,
    2,
  )}\n`,
);

// ---------------------------------------------------------------------------------------------
// Taxonomy + author.
await writeCategories();
await writeAuthor();

// ---------------------------------------------------------------------------------------------
// Report.
let totalBytes = 0;
for (const [rel, info] of mediaResult) totalBytes += info.bytes;
report.media = {
  files: mediaResult.size,
  bytes: totalBytes,
  failures: mediaFailures,
  items: Object.fromEntries([...mediaResult].map(([rel, i]) => [rel, { source: i.source, width: i.width, height: i.height, bytes: i.bytes, originalBytes: i.originalBytes }])),
};
const counts = Object.fromEntries(LOCALES.map((l) => [l, { published: 0, draft: 0 }]));
for (const a of report.articles) for (const [l, v] of Object.entries(a.locales)) counts[l][v.draft ? 'draft' : 'published']++;
report.counts = counts;
await writeFile(path.join(ROOT, 'scripts', 'migrate', 'report.json'), `${JSON.stringify(report, null, 2)}\n`);

console.log(`articles: ${report.articles.length} keys`);
console.table(counts);
console.log(`pages: ${report.pages.filter((p) => p.key).length} (about fr, draft)`);
console.log(`media: ${mediaResult.size} files, ${(totalBytes / 1024 / 1024).toFixed(2)} MB; failures: ${mediaFailures.length}`);
console.log(`redirects: ${redirects.length}`);

// ---------------------------------------------------------------------------------------------
function primaryCategory(source, permalink) {
  if (permalink) {
    const seg = safeDecode(new URL(permalink).pathname.split('/')[2] ?? '');
    if (CATEGORY_BY_PERMALINK[seg]) return CATEGORY_BY_PERMALINK[seg];
  }
  for (const c of source.categories ?? []) if (CATEGORY_BY_WP_ID[c.id]) return CATEGORY_BY_WP_ID[c.id];
  return 'screen-exposure';
}

/** Description from the WP excerpt: drop "[…]", keep whole sentences up to 160 characters. */
function buildDescription(excerptHtml, body) {
  let text = fixControlChars(htmlToText(excerptHtml ?? ''))
    .replace(/\s*\[(?:…|\.\.\.|&hellip;)\]\s*$/u, '')
    .replace(/\s*(?:…|\.\.\.)$/u, '');
  if (!text) {
    const firstPara = body.split(/\n\n/).find((p) => p && !/^[#!\[>|-]/.test(p)) ?? '';
    text = normalizeSpace(firstPara.replace(/\[\^\d+\]/g, '').replace(/[*_`]/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'));
  }
  const sentences = text.match(/[^.!?؟]+[.!?؟]+["»”)]*\s*|[^.!?؟]+$/gu) ?? [text];
  let out = '';
  for (const s of sentences) {
    if ((out + s).trim().length > 160) break;
    out += s;
  }
  out = out.trim();
  if (out.length < 60) {
    out = text.length <= 160 ? text : `${text.slice(0, 157).replace(/\s+\S*$/, '')}…`;
  }
  return out;
}

/** Flags locale files that look untranslated (wrong script / wrong language), content.md H3. */
function languageMix(body, locale) {
  const prose = body
    .split('\n')
    .filter((l) => !/^\[\^\d+\]:/.test(l))
    .join('\n')
    .replace(/\]\([^)]*\)/g, ']')
    .replace(/https?:\/\/\S+/g, '');
  if (locale === 'ar' || locale === 'fa') {
    const latin = (prose.match(/[A-Za-zÀ-ÿ]/g) ?? []).length;
    const arabic = (prose.match(/[؀-ۿ]/g) ?? []).length;
    const ratio = latin / Math.max(1, latin + arabic);
    if (ratio > 0.12) return `possibly untranslated: ${Math.round(ratio * 100)}% Latin script in the ${locale} text`;
    return null;
  }
  if (locale === 'en' || locale === 'es') {
    const words = prose.toLowerCase().match(/\p{L}+/gu) ?? [];
    const fr = words.filter((w) => FRENCH_MARKERS.has(w)).length;
    const ratio = fr / Math.max(1, words.length);
    if (ratio > 0.04) return `possibly untranslated: ${Math.round(ratio * 100)}% French function words in the ${locale} text`;
  }
  return null;
}

async function writeCategories() {
  const categories = {
    'screen-exposure': {
      labels: { en: 'Screen exposure', fr: 'Exposition aux écrans', es: 'Exposición a las pantallas', ar: 'التعرض للشاشات', fa: 'مواجهه با صفحه‌نمایش' },
      legacyWpIds: [25, 53, 58],
    },
    'parental-education': {
      labels: { en: 'Parenting', fr: 'Éducation parentale', es: 'Educación parental', ar: 'التربية الوالدية', fa: 'فرزندپروری' },
      legacyWpIds: [27, 59],
    },
    'research-findings': {
      labels: { en: 'Research findings', fr: 'Études scientifiques', es: 'Hallazgos científicos', ar: 'نتائج الأبحاث', fa: 'یافته‌های پژوهشی' },
      legacyWpIds: [29, 64],
    },
    'screen-time-alternatives': {
      labels: { en: 'Screen-free alternatives', fr: 'Alternatives aux écrans', es: 'Alternativas a las pantallas', ar: 'بدائل الشاشات', fa: 'جایگزین‌های صفحه‌نمایش' },
      legacyWpIds: [26],
    },
    workshops: {
      labels: { en: 'Workshops', fr: 'Ateliers', es: 'Talleres', ar: 'ورش العمل', fa: 'کارگاه‌ها' },
      legacyWpIds: [28],
    },
  };
  await mkdir(path.join(CONTENT_DIR, 'taxonomies'), { recursive: true });
  await writeFile(
    path.join(CONTENT_DIR, 'taxonomies', 'categories.yml'),
    `# Article categories: key -> label per locale. Articles reference the key in frontmatter "category".\n${yaml.dump(categories, { lineWidth: -1 })}`,
  );
}

async function writeAuthor() {
  const team = {
    en: ['CuroSee team', 'Editorial team', 'The CuroSee editorial team writes and reviews articles about healthy, balanced screen use for families.'],
    fr: ['Équipe CuroSee', 'Équipe éditoriale', "L'équipe éditoriale de CuroSee rédige et relit des articles sur un usage sain et équilibré des écrans en famille."],
    es: ['Equipo de CuroSee', 'Equipo editorial', 'El equipo editorial de CuroSee escribe y revisa artículos sobre un uso saludable y equilibrado de las pantallas en familia.'],
    ar: ['فريق CuroSee', 'فريق التحرير', 'يكتب فريق تحرير CuroSee مقالات حول الاستخدام الصحي والمتوازن للشاشات في الأسرة ويراجعها.'],
    fa: ['تیم CuroSee', 'تیم تحریریه', 'تیم تحریریهٔ CuroSee مقاله‌هایی دربارهٔ استفادهٔ سالم و متعادل از صفحه‌نمایش در خانواده می‌نویسد و بازبینی می‌کند.'],
  };
  for (const [locale, [name, role, bio]] of Object.entries(team)) {
    const file = path.join(CONTENT_DIR, 'authors', 'curosee-team', `index.${locale}.md`);
    await mkdir(path.dirname(file), { recursive: true });
    const data = {
      translationKey: 'curosee-team',
      name,
      role,
      sourceLocale: 'en',
      translation: locale === 'en' ? { status: 'source' } : { status: 'machine', sourceHash: bodyHash(team.en[2]) },
    };
    await writeFile(file, stringifyFrontmatter(data, bio));
  }
}

function wordCount(s) {
  return (s.match(/\p{L}{2,}/gu) ?? []).length;
}

function htmlText(html) {
  return domino.createDocument(`<body>${preClean(html).html}</body>`).body.textContent ?? '';
}

function safeDecode(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function unique(arr) {
  return [...new Set(arr)];
}
