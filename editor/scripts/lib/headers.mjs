// Reads the response headers from the three host configurations, so that the local preview server and the checks use
// the same values as production.
import { readFileSync } from 'node:fs';

/**
 * Cloudflare Pages / Netlify `_headers` file → { path pattern: { header: value } }.
 * @param {string} text
 * @returns {Record<string, Record<string, string>>}
 */
export function parseHeadersFile(text) {
  /** @type {Record<string, Record<string, string>>} */
  const rules = {};
  let current = '';
  for (const line of text.split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      current = line.trim();
      rules[current] ??= {};
      continue;
    }
    const at = line.indexOf(':');
    rules[current][line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return rules;
}

/** Caddyfile `header { Name "value" }` block. @param {string} text */
export function parseCaddyHeaders(text) {
  return collect(text, /^\s+(?!Cache-Control)([A-Z][A-Za-z-]+) "([^"]+)"\s*$/gm);
}

/** nginx `add_header Name "value" always;` lines. @param {string} text */
export function parseNginxHeaders(text) {
  return collect(text, /^\s*add_header (?!Cache-Control)([A-Za-z-]+) "([^"]+)" always;\s*$/gm);
}

/** Content-Security-Policy value → { directive: sources[] }. @param {string} csp */
export function parseCsp(csp) {
  return Object.fromEntries(
    csp.split(';').map((part) => {
      const [name, ...sources] = part.trim().split(/\s+/);
      return [name, sources];
    }),
  );
}

/**
 * Headers for a request path, with later rules winning (as on Cloudflare Pages when the header is repeated here).
 * @param {Record<string, Record<string, string>>} rules @param {string} pathname
 */
export function headersFor(rules, pathname) {
  let out = {};
  for (const [pattern, headers] of Object.entries(rules)) {
    const prefix = pattern.replace(/\*$/, '');
    if (pattern.endsWith('*') ? pathname.startsWith(prefix) : pathname === pattern) out = { ...out, ...headers };
  }
  return out;
}

/** @param {URL} url */
export const read = (url) => readFileSync(url, 'utf8');

/** @param {string} text @param {RegExp} re */
function collect(text, re) {
  return Object.fromEntries([...text.matchAll(re)].map((m) => [m[1], m[2]]));
}
