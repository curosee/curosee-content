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
 * (".../wiki/ویکی‌پدیا", ".../Dunning–Kruger_effect", ".../L’Express", ".../حجب-«روبلوكس»/7545223").
 * Three cases fail:
 * - the trailing run of punctuation (the ASCII marks GFM trims, any non-ASCII punctuation, symbol,
 *   invisible format character or space) holds a non-ASCII character: ".../a؛", ".../a)،", ".../a»";
 * - the URL ends in non-Latin letters glued to an ASCII letter or digit, or to sentence punctuation:
 *   ".../aمتن", ".../c)و", ".../a.متن", ".../تهران)و". After "/", "-", "_" and the like they are a
 *   path segment, and so are ".../تصنيف:ألعاب" (":" between non-Latin letters) and ".../1۲۳";
 * - the URL ends in ASCII letters or digits after a mark that ends a sentence or a quote:
 *   ".../a—or", ".../a…and", ".../a،2024", ".../a»,texte", and after ’ a short ending such as ’s.
 * @param {string} url the bare URL as written in the Markdown source
 * @returns {{ char: string, fix: 'space' | 'angle' | 'https' } | null} the first swallowed
 *   character and the fix: a space before it; <url> for closing quotes, closing brackets and
 *   no-break spaces, which belong to the text around the URL; or, for a www. URL, where <www...>
 *   is not a link, https:// in front and <https://...>
 */
export function autolinkSwallowedChar(url) {
  const cut = swallowedAt(url);
  if (cut < 0) return null;
  const char = /[^\x00-\x7F]/u.exec(url.slice(cut))?.[0] ?? url[cut];
  if (!/[\p{Pe}\p{Pf}\p{Zs}»›]/u.test(char)) return { char, fix: 'space' };
  return { char, fix: /^www\./i.test(url) ? 'https' : 'angle' };
}

/** Index where the text glued to the end of a bare URL starts, or -1. */
function swallowedAt(url) {
  const tail = TRAIL_RE.exec(url)?.[0] ?? '';
  if (/[^\x00-\x7F]/.test(tail)) return url.length - tail.length;
  if (tail !== '') return -1;

  const letters = GLUED_LETTERS_RE.exec(url);
  if (letters) {
    const before = url.slice(0, letters.index);
    const punct = GLUE_PUNCT_RE.exec(before)?.[0] ?? '';
    const prev = before.slice(0, before.length - punct.length).slice(-1);
    // ".../تصنيف:ألعاب": a ":" between non-Latin letters is a namespace in the path. Other marks
    // there (".../تهران)و", ".../تهران.و") are the sentence around the URL.
    if (punct === ':' && NON_LATIN_LETTER_RE.test(prev)) return -1;
    if (punct) return before.length - punct.length;
    // ".../1۲۳": digits after digits.
    if (/[0-9]$/.test(before) && /^\p{N}/u.test(letters[0])) return -1;
    return /[A-Za-z0-9]$/.test(before) ? letters.index : -1;
  }

  const ascii = /[A-Za-z0-9]+$/.exec(url);
  if (ascii) {
    const before = url.slice(0, ascii.index);
    const punct = /[!"'),.:;?\]}]*$/.exec(before)?.[0] ?? '';
    const mark = before.slice(0, before.length - punct.length).slice(-1);
    if (mark === '’') return punct === '' && ascii[0].length <= 2 ? before.length - 1 : -1;
    if (SENTENCE_MARK_RE.test(mark)) return before.length - punct.length - 1;
  }
  return -1;
}

const NON_ASCII_PUNCT = String.raw`(?![\x00-\x7F])[\p{P}\p{S}\p{Cf}\p{Zs}]`;
/** Trailing punctuation: the ASCII marks either GFM path trims, plus any non-ASCII mark. */
const TRAIL_RE = new RegExp(String.raw`(?:[!"&')*,.:;<>?\]_}~]|${NON_ASCII_PUNCT})+$`, 'u');
/** Non-Latin letters (with marks, digits and ZWNJ) at the end of the URL. */
const GLUED_LETTERS_RE = /(?:(?![\x00-\x7F])(?!\p{Script=Latin})[\p{L}\p{M}\p{N}\p{Cf}])+$/u;
const NON_LATIN_LETTER_RE = /^(?![\x00-\x7F])(?!\p{Script=Latin})\p{L}$/u;
/** Marks that end a sentence or a quote, after which ASCII letters are the next word: — … » ” › and Arabic-script punctuation. */
const SENTENCE_MARK_RE = /^(?:[—…»”›]|(?=\p{Script_Extensions=Arabic})\p{P})$/u;
/** Sentence punctuation that cannot start a path segment (unlike / - _ = # %). */
const GLUE_PUNCT_RE = new RegExp(String.raw`(?:[!"'),.:;>?\]}]|${NON_ASCII_PUNCT})+$`, 'u');
