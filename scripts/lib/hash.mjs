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

/**
 * Fingerprint of everything a reader reads in one language: title, description, FAQ and body. A review record
 * (docs/editorial/reviews/) carries the fingerprint of the text that was checked, so a verdict cannot outlive it.
 * Other frontmatter (draft, date, image...) does not change it.
 * @param {Record<string, any>} data frontmatter
 * @param {string} body
 */
export function textFingerprint(data, body) {
  const faq = Array.isArray(data.faq) ? data.faq.map((f) => [f?.q, f?.a]) : [];
  return bodyHash(JSON.stringify([data.title, data.description, faq, body.replace(/\r\n/g, '\n').trim()]));
}
