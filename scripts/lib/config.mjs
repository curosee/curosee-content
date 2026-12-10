// Shared constants for content tooling (migration + content:check).
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repository root. CONTENT_ROOT overrides it (tests run content:check against fixtures). */
export const ROOT = process.env.CONTENT_ROOT
  ? path.resolve(process.env.CONTENT_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CONTENT_DIR = path.join(ROOT, 'content');
export const MEDIA_DIR = path.join(ROOT, 'media');

export const LOCALES = /** @type {const} */ (['en', 'fr', 'es', 'ar', 'fa']);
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
export const MEDIA_EXTENSIONS = ['.webp', '.avif', '.jpg', '.jpeg', '.png', '.svg', '.gif'];

/** App routes (locale-agnostic) that internal Markdown links may point to besides content entries. */
export const KNOWN_APP_ROUTES = [
  '/',
  '/articles',
  '/courses',
  '/tools',
  '/contact',
  '/about',
  '/privacy',
  '/terms',
  '/cookie',
  '/login',
  '/register',
  '/dashboard',
];
export const KNOWN_APP_ROUTE_PREFIXES = ['/courses/', '/tools/'];
