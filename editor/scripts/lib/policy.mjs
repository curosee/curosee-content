// Security and workflow rules for the CMS config and the response headers of editor.curosee.com.
import { parseCsp } from './headers.mjs';

export const REPO = 'curosee/curosee-content';
/** The editor's origin. The sign-in helper (editor-auth) is served on it at /oauth, behind Cloudflare Access. */
export const EDITOR_ORIGIN = 'https://editor.curosee.com';
export const AUTH_ENDPOINT = 'oauth/authorize';
export const LOCALES = ['en', 'fr', 'es', 'ar', 'fa', 'pt'];

/** Origins the editor may contact besides itself. Anything else in connect-src fails the check. */
export const ALLOWED_CONNECT = ['https://api.github.com', 'https://www.githubstatus.com'];
export const ALLOWED_IMG = ['https://avatars.githubusercontent.com'];

/** Walks every field, with its parent, of a field list (object/list subfields included). */
export function* walkFields(fields, parent = null, prefix = '') {
  for (const field of fields ?? []) {
    const p = prefix ? `${prefix}.${field.name}` : field.name;
    yield { field, parent, path: p };
    if (field.fields) yield* walkFields(field.fields, field, p);
    if (field.field) yield* walkFields([field.field], field, `${p}[]`);
  }
}

const isOptional = (field) => field.required === false;

/**
 * @param {any} config parsed config.yml
 * @param {string} csp Content-Security-Policy value
 * @returns {string[]} errors
 */
export function checkConfigPolicy(config, csp) {
  const errors = [];
  const backend = config.backend ?? {};
  if (backend.name !== 'github') errors.push('backend.name must be github');
  if (backend.repo !== REPO) errors.push(`backend.repo must be ${REPO}`);
  if (backend.branch !== 'main') errors.push('backend.branch must be main');
  if (backend.open_authoring) errors.push('open_authoring must stay off (it needs an OAuth app with access to all repositories)');
  // Sign-in goes to editor-auth on the editor's own origin (same Access session, no extra CSP origin).
  if (backend.base_url !== EDITOR_ORIGIN) errors.push(`backend.base_url must be ${EDITOR_ORIGIN} (editor-auth is served there at /oauth)`);
  if (backend.auth_endpoint !== AUTH_ENDPOINT) errors.push(`backend.auth_endpoint must be ${AUTH_ENDPOINT}`);
  if (config.publish_mode !== 'editorial_workflow') errors.push('publish_mode must be editorial_workflow (every change is a pull request)');
  if (config.output?.omit_empty_optional_fields !== true) errors.push('output.omit_empty_optional_fields must be true (the schemas reject null and "")');
  if (config.editor?.preview !== false) errors.push('editor.preview must be false (no preview pane: it would not match the site and renders HTML)');
  if (config.media_folder !== 'media' || config.public_folder !== '/media') errors.push('media_folder must be media and public_folder /media');
  if (config.media_libraries?.stock_assets?.providers?.length) errors.push('stock photo providers need more CSP origins and put third-party images in the repo: keep providers: []');
  for (const name of ['cloudinary', 'uploadcare']) if (config.media_libraries?.[name] || config.media_library?.name === name) errors.push(`media library ${name} is not allowed`);

  const i18n = config.i18n ?? {};
  if (i18n.structure !== 'multiple_files') errors.push('i18n.structure must be multiple_files (index.<locale>.md)');
  if (JSON.stringify(i18n.locales) !== JSON.stringify(LOCALES)) errors.push(`i18n.locales must be ${LOCALES.join(', ')}`);
  if ((i18n.default_locale ?? i18n.locales?.[0]) !== 'en') errors.push('i18n.default_locale must be en');

  for (const collection of config.collections ?? []) {
    const c = collection.name;
    if (!collection.folder) errors.push(`${c}: only folder collections are expected`);
    if (collection.publish !== false) errors.push(`${c}: publish must be false (merging on GitHub publishes, after content:check and a review)`);
    if (collection.delete !== false) errors.push(`${c}: delete must be false (deletions need redirects: do them by pull request)`);
    if (collection.i18n !== true) errors.push(`${c}: i18n must be true`);
    if (collection.editor?.preview === true) errors.push(`${c}: preview must stay off`);
    for (const key of ['media_folder', 'public_folder']) {
      if (collection[key] !== undefined && !String(collection[key]).startsWith('/media/')) errors.push(`${c}: ${key} must be under /media/`);
    }
    if (collection.media_folder !== collection.public_folder) errors.push(`${c}: media_folder and public_folder must be the same /media/... path`);
    for (const { field, parent, path } of walkFields(collection.fields)) {
      const where = `${c}: ${path}`;
      if (field.default !== undefined && isOptional(field)) errors.push(`${where}: no default on optional fields (the CMS writes it into existing entries on save)`);
      // In an i18n collection a field without i18n is stored in the default language only, and dropped from the others.
      const topLevelOrTranslated = !parent || (parent.i18n === true && parent.fields);
      if (topLevelOrTranslated && ![true, 'duplicate', 'sync'].includes(field.i18n)) errors.push(`${where}: set i18n (true, duplicate or sync)`);
      if (['richtext', 'markdown'].includes(field.widget) && field.sanitize_preview === false) errors.push(`${where}: sanitize_preview must stay on`);
      if (field.widget === 'image' || field.widget === 'file') {
        if (field.choose_url !== false) errors.push(`${where}: choose_url must be false (images must live in this repository)`);
      }
      if (field.widget === 'string' && field.use_emoji_autocomplete) errors.push(`${where}: emoji autocomplete loads data from a CDN that the CSP blocks`);
    }
  }

  const defaults = config.field_defaults?.richtext ?? config.field_defaults?.markdown;
  if (defaults?.sanitize_preview === false) errors.push('field_defaults: sanitize_preview must stay on');
  if (defaults?.captioned_images !== false) errors.push('field_defaults: captioned_images must be false (captions are written as HTML, which content:check rejects)');
  if (defaults?.linked_images !== false) errors.push('field_defaults: linked_images must be false');

  errors.push(...checkCsp(csp));
  return errors;
}

/**
 * @param {string} csp @param {string | undefined} authOrigin
 * @returns {string[]} errors
 */
export function checkCsp(csp, authOrigin) {
  const errors = [];
  if (!csp) return ['no Content-Security-Policy'];
  const d = parseCsp(csp);
  const expectExactly = (name, sources) => {
    if (JSON.stringify([...(d[name] ?? [])].sort()) !== JSON.stringify([...sources].sort())) errors.push(`CSP ${name} must be exactly ${sources.join(' ')} (is ${(d[name] ?? []).join(' ') || 'missing'})`);
  };
  expectExactly('default-src', ["'none'"]);
  expectExactly('script-src', ["'self'", "'wasm-unsafe-eval'"]);
  expectExactly('object-src', ["'none'"]);
  expectExactly('base-uri', ["'none'"]);
  expectExactly('frame-ancestors', ["'none'"]);
  expectExactly('form-action', ["'self'"]);
  const connect = d['connect-src'] ?? [];
  const allowedConnect = ["'self'", 'blob:', 'data:', ...ALLOWED_CONNECT, ...(authOrigin ? [authOrigin] : [])];
  for (const src of connect) if (!allowedConnect.includes(src)) errors.push(`CSP connect-src: ${src} is not allowed`);
  for (const src of ['https://api.github.com', authOrigin].filter(Boolean)) if (!connect.includes(src)) errors.push(`CSP connect-src must include ${src}`);
  const allowedImg = ["'self'", 'blob:', 'data:', ...ALLOWED_IMG];
  for (const src of d['img-src'] ?? []) if (!allowedImg.includes(src)) errors.push(`CSP img-src: ${src} is not allowed`);
  for (const [name, sources] of Object.entries(d)) {
    for (const src of sources) {
      if (src === '*' || src === 'https:' || src === 'http:' || /unpkg|jsdelivr|cdnjs/.test(src)) errors.push(`CSP ${name}: ${src} is not allowed (no CDN or wildcard)`);
      if (src === "'unsafe-eval'") errors.push(`CSP ${name}: 'unsafe-eval' is not allowed`);
      if (src === "'unsafe-inline'" && name !== 'style-src') errors.push(`CSP ${name}: 'unsafe-inline' is only allowed in style-src`);
    }
  }
  return errors;
}

/**
 * The three host configurations must send the same security headers.
 * @param {Record<string, Record<string, string>>} sets name → headers
 * @returns {string[]} errors
 */
export function compareHeaderSets(sets) {
  const errors = [];
  const [[refName, ref], ...others] = Object.entries(sets);
  for (const [name, headers] of others) {
    for (const key of new Set([...Object.keys(ref), ...Object.keys(headers)])) {
      if (ref[key] !== headers[key]) errors.push(`header ${key}: ${refName} has ${JSON.stringify(ref[key])}, ${name} has ${JSON.stringify(headers[key])}`);
    }
  }
  if (!/noindex/.test(ref['X-Robots-Tag'] ?? '')) errors.push('X-Robots-Tag must contain noindex');
  for (const key of ['X-Content-Type-Options', 'Referrer-Policy', 'Strict-Transport-Security', 'X-Frame-Options']) if (!ref[key]) errors.push(`${key} header missing`);
  return errors;
}
