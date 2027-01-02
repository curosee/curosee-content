// Shared constants for content tooling (migration + content:check).
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repository root. CONTENT_ROOT overrides it (tests run content:check against fixtures). */
export const ROOT = process.env.CONTENT_ROOT
  ? path.resolve(process.env.CONTENT_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CONTENT_DIR = path.join(ROOT, 'content');
export const MEDIA_DIR = path.join(ROOT, 'media');

export const LOCALES = /** @type {const} */ (['en', 'fr', 'es', 'ar', 'fa', 'pt']);
export const RTL_LOCALES = /** @type {const} */ (['ar', 'fa']);
export const DEFAULT_LOCALE = 'en';

/**
 * Collections validated by content:check. Each entry is a folder of leaf bundles:
 * content/<collection>/<key>/index.<locale>.md
 */
export const COLLECTIONS = /** @type {const} */ (['articles', 'pages', 'authors']);

/** Public URL prefix of each collection (locale-agnostic; the app adds /<locale>). */
export const COLLECTION_ROUTES = {
  articles: '/articles/',
  pages: '/pages/',
  authors: '/authors/',
};

/** ASCII kebab-case: folder names, translationKeys, tags, category keys. */
export const KEY_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Media budget (bytes). Above WARN: warning. Above MAX: error. */
export const MEDIA_WARN_BYTES = 400 * 1024;
export const MEDIA_MAX_BYTES = 1024 * 1024;
export const MEDIA_MAX_DIMENSION = 2000;
// SVG is not allowed: it can carry scripts and event handlers, and it is served from the same origin.
export const MEDIA_EXTENSIONS = ['.webp', '.avif', '.jpg', '.jpeg', '.png', '.gif'];

/**
 * /media/... image path. Every segment starts with [a-z0-9], so `..`, `.` and empty (`//`) segments are impossible.
 * Used by the frontmatter schema (image fields) and by content:check for Markdown images.
 */
export const MEDIA_PATH_RE = /^\/media(?:\/[a-z0-9][a-z0-9_.-]*)+\.(?:webp|avif|jpe?g|png|gif)$/;

/** Site path: one leading slash, not `//` or `/\` (protocol-relative URLs), no whitespace or backslashes. */
export const SITE_PATH_RE = /^\/(?![/\\])[^\s\\]*$/;

/** https URL with a host and no user:password@ part (zod also parses it with new URL() and checks the protocol). */
export const HTTPS_URL_RE = /^https:\/\/(?![^/?#]*@)[^\s\\]+$/;

/** URL schemes allowed in Markdown links. Anything else (http:, javascript:, data:, vbscript:, file:, …) is an error. */
export const ALLOWED_LINK_SCHEMES = ['https:', 'mailto:', 'tel:'];

/**
 * Raw HTML tags allowed in Markdown bodies (attribute-less only, e.g. `sup`, `sub`, `br`). Empty: no raw HTML at all,
 * so the app can render Markdown with HTML disabled. Anything else is an error in published files.
 * @type {string[]}
 */
export const ALLOWED_HTML_TAGS = [];

/**
 * The tools and printables an article can send a reader to (listed for writers in docs/editorial/editorial-line.md).
 * `/print/<id>` is the print page of one printable, without an account; `/printables/<slug>` its library page.
 */
export const ASSET_PAGES = [
  ...['screen-time', 'media-plan', 'sleep-risk-calculator', 'family-scheduler', 'detox-challenge', 'content-recommender'].map((t) => `/tools/${t}`),
  ...['sticker-chart-7', 'sticker-chart-14', 'sticker-chart-30', 'sticker-sheet', 'bedtime-chart-blank', 'family-agreement-blank'].map((p) => `/print/${p}`),
  ...['screen-free-week', 'activities'].map((p) => `/printables/${p}`),
  ...['calm-limit-setter', 'conflict-de-escalation', 'connection-first', 'conversation-starters', 'micro-alternatives', 'urge-surfing'].map((c) => `/printables/${c}`),
  ...['ages-0-2', 'ages-3-5', 'ages-6-9', 'ages-10-12', 'teens', 'together'].map((d) => `/printables/activity-cards-${d}`),
  // Second-edition courses (curosee/digital-wellbeing-courses catalog.yml). Articles may link to them directly; the
  // first-edition paths in plan.csv still count because the app redirects them to these.
  ...[
    'see-screens-in-your-family',
    'set-up-screens-at-home',
    'keep-going-with-screens',
    'see-what-your-phone-does',
    'set-up-your-phone-nights-and-rules',
    'hard-moments-other-people-long-run',
    'worried-about-an-adults-screen-use',
    'talking-with-an-adult-about-screens',
    'supporting-an-adult-hard-cases',
    'what-a-teacher-can-do-about-screens',
  ].map((c) => `/courses/${c}`),
];

/** App routes (locale-agnostic) that internal Markdown links may point to besides content entries. */
export const KNOWN_APP_ROUTES = [
  '/',
  '/articles',
  '/courses',
  '/tools',
  '/printables',
  '/contact',
  '/about',
  '/privacy',
  '/terms',
  '/cookie',
  '/legal-notice',
  '/help',
  '/login',
  '/register',
  '/dashboard',
  '/classroom',
  ...ASSET_PAGES,
];
/** `/classroom/<kit>` and `/classroom/<kit>/family` are the kit pages of content/classroom. */
export const KNOWN_APP_ROUTE_PREFIXES = ['/courses/', '/tools/', '/printables/activities/', '/classroom/'];
