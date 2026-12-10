// Security rules for Markdown links, images and raw HTML. The app renders this content and anyone can open a PR,
// so content:check is a security boundary: these checks are errors even in drafts.
import { ALLOWED_HTML_TAGS, ALLOWED_LINK_SCHEMES } from './config.mjs';

/**
 * Scheme of a URL as a browser sees it: browsers drop ASCII tab/newline anywhere and leading control characters
 * and spaces, so `java\tscript:` is `javascript:`. (remark has already decoded entities such as `&#58;`.)
 * @param {string} url
 * @returns {string | null} lower-case scheme with the colon, or null for scheme-less URLs
 */
export function urlScheme(url) {
  const cleaned = url.replace(/[\t\n\r]/g, '').replace(/^[\u0000- ]+/, '');
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(cleaned);
  return m ? `${m[1].toLowerCase()}:` : null;
}

/**
 * Why a link or image URL is unsafe, or null. Allowed: ALLOWED_LINK_SCHEMES (https:, mailto:, tel:) and
 * scheme-less site paths/anchors. Rejected: any other scheme, protocol-relative `//host` (also `\\host`, `/\host`),
 * backslashes.
 * @param {string} url
 */
export function unsafeUrlReason(url) {
  const scheme = urlScheme(url);
  if (scheme && !ALLOWED_LINK_SCHEMES.includes(scheme)) {
    return `disallowed scheme ${scheme}${scheme === 'http:' ? ' (use https://)' : ''} (allowed: ${ALLOWED_LINK_SCHEMES.join(' ')}, /paths, #anchors)`;
  }
  const trimmed = url.replace(/[\t\n\r]/g, '').replace(/^[\u0000- ]+/, '');
  if (/^[/\\]{2}/.test(trimmed)) return 'protocol-relative URL (use https:// or a site path)';
  if (url.includes('\\')) return 'backslash in URL';
  return null;
}

/** Markup that can run script or load active content. */
const DANGEROUS_HTML = [
  {
    re: /<\s*\/?\s*(?:script|iframe|frame|frameset|object|embed|applet|style|link|meta|base|form|input|button|svg|math|template|noscript)\b/i,
    what: 'active element',
  },
  { re: /\son[a-z]+\s*=/i, what: 'event handler attribute' },
  { re: /(?:href|src|action|formaction|xlink:href|srcdoc|data)\s*=\s*["']?\s*(?:javascript|vbscript|data):/i, what: 'script URL' },
];

/**
 * Classifies a raw HTML fragment (a remark `html` node).
 * - `{ level: 'dangerous', reason }`: script-capable markup (error even in drafts)
 * - `{ level: 'disallowed' }`: anything but attribute-less ALLOWED_HTML_TAGS (error in published files)
 * - `null`: allowed
 * @param {string} html
 * @returns {{ level: 'dangerous', reason: string } | { level: 'disallowed' } | null}
 */
export function classifyHtml(html) {
  const danger = DANGEROUS_HTML.find((d) => d.re.test(html));
  if (danger) return { level: 'dangerous', reason: danger.what };
  const tags = [...html.matchAll(/<\s*\/?\s*([a-z][a-z0-9-]*)([^>]*)>/gi)];
  const onlyTags = html.replace(/<[^>]*>/g, '').trim() === '';
  const allowed = tags.length > 0 && onlyTags && tags.every(([, name, attrs]) => ALLOWED_HTML_TAGS.includes(name.toLowerCase()) && /^\s*\/?\s*$/.test(attrs));
  return allowed ? null : { level: 'disallowed' };
}
