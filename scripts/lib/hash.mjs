import { createHash } from 'node:crypto';

/**
 * Hash of a Markdown body, used as translation.sourceHash: a translation records the hash of the
 * source-locale body it was made from; content:check warns when the source has changed since.
 * @param {string} body
 */
export function bodyHash(body) {
  const normalized = body.replace(/\r\n/g, '\n').trim();
  return createHash('sha256').update(normalized, 'utf8').digest('hex').slice(0, 16);
}
