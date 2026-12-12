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

/**
 * GFM turns a bare URL into a link up to the next whitespace, dropping only trailing ASCII
 * punctuation (. , ; ) and so on). Anything else glued to the URL becomes part of the href:
 * "https://example.org/a؛ text" links to ".../a%D8%9B". Returns the first character of a bare
 * URL that is almost certainly the surrounding text, or null: non-ASCII punctuation, symbols and
 * invisible format characters (، ؛ ؟ « » ’ ” … ZWNJ), or a non-Latin letter or digit directly
 * after an ASCII letter or digit (".../aمتن"). Non-ASCII path segments such as
 * ".../wiki/صفحه" or ".../Télévision" pass.
 * @param {string} url the bare URL as written in the Markdown source
 */
export function autolinkSwallowedChar(url) {
  const m = /(?=[^\x00-\x7F])[\p{P}\p{S}\p{Cf}]|(?<=[A-Za-z0-9])(?=[^\x00-\x7F])(?!\p{Script=Latin})[\p{L}\p{N}]/u.exec(url);
  return m ? m[0] : null;
}
