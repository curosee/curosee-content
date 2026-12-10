// Small Markdown lint helpers shared by the migration and content:check.

/**
 * Paragraphs (≥ minLength characters) that appear more than once in a body: usually a paste error.
 * @param {string} body
 * @param {number} [minLength]
 */
export function duplicateParagraphs(body, minLength = 120) {
  const seen = new Map();
  /** @type {string[]} */
  const dups = [];
  for (const block of body.split(/\n{2,}/)) {
    const p = block.trim().replace(/\s+/g, ' ');
    if (p.length < minLength || /^(\[\^\d+\]:|#|!\[|\|)/.test(p)) continue;
    if (seen.has(p) && seen.get(p) === 1) dups.push(p.slice(0, 80));
    seen.set(p, (seen.get(p) ?? 0) + 1);
  }
  return dups;
}

/**
 * Footnote references and definitions in a Markdown body.
 * @param {string} body
 */
export function footnotes(body) {
  const defs = new Set([...body.matchAll(/^\[\^([^\]\s]+)\]:/gm)].map((m) => m[1]));
  const refs = new Set([...body.matchAll(/\[\^([^\]\s]+)\](?!:)/g)].map((m) => m[1]));
  return { defs, refs };
}
