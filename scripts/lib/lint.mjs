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
 * punctuation (. , ; ) and so on). Anything else glued to the end of the URL becomes part of the
 * href: "https://example.org/a؛ text" links to ".../a%D8%9B".
 *
 * Only the end of the URL is looked at, so non-ASCII characters inside a path pass
 * (".../wiki/ویکی‌پدیا", ".../Dunning–Kruger_effect", ".../حجب-«روبلوكس»/7545223"). Two cases fail:
 * - the trailing run of punctuation (the ASCII marks GFM trims, any non-ASCII punctuation, symbol,
 *   invisible format character or space) holds a non-ASCII character: ".../a؛", ".../a)،", ".../a»";
 * - the URL ends in non-Latin letters glued to an ASCII letter or digit, or to sentence punctuation:
 *   ".../aمتن", ".../c)و", ".../a.متن". After "/", "-", "_" and the like they are a path segment.
 * @param {string} url the bare URL as written in the Markdown source
 * @returns {{ char: string, fix: 'space' | 'angle' } | null} the first swallowed character, and
 *   whether a space before it ('space') or writing <url> ('angle', for closing quotes and brackets
 *   and no-break spaces, which belong to the text around the URL) is the fix
 */
export function autolinkSwallowedChar(url) {
  const tail = TRAIL_RE.exec(url)?.[0] ?? '';
  let cut = -1;
  if (/[^\x00-\x7F]/.test(tail)) cut = url.length - tail.length;
  else if (tail === '') {
    const letters = GLUED_LETTERS_RE.exec(url);
    if (letters) {
      const before = url.slice(0, letters.index);
      const punct = GLUE_PUNCT_RE.exec(before)?.[0] ?? '';
      if (punct) cut = before.length - punct.length;
      else if (/[A-Za-z0-9]$/.test(before)) cut = letters.index;
    }
  }
  if (cut < 0) return null;
  const char = /[^\x00-\x7F]/u.exec(url.slice(cut))?.[0] ?? url[cut];
  return { char, fix: /[\p{Pe}\p{Pf}\p{Zs}»›]/u.test(char) ? 'angle' : 'space' };
}

const NON_ASCII_PUNCT = String.raw`(?![\x00-\x7F])[\p{P}\p{S}\p{Cf}\p{Zs}]`;
/** Trailing punctuation: the ASCII marks either GFM path trims, plus any non-ASCII mark. */
const TRAIL_RE = new RegExp(String.raw`(?:[!"&')*,.:;<>?\]_}~]|${NON_ASCII_PUNCT})+$`, 'u');
/** Non-Latin letters (with marks, digits and ZWNJ) at the end of the URL. */
const GLUED_LETTERS_RE = /(?:(?![\x00-\x7F])(?!\p{Script=Latin})[\p{L}\p{M}\p{N}\p{Cf}])+$/u;
/** Sentence punctuation that cannot start a path segment (unlike / - _ = # %). */
const GLUE_PUNCT_RE = new RegExp(String.raw`(?:[!"'),.:;>?\]}]|${NON_ASCII_PUNCT})+$`, 'u');
