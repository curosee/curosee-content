// Residue patterns that must never appear in published content (AI paste artefacts, WP markup).
// content:check reports them as errors in published files and as warnings in drafts.

/** @type {{ id: string, re: RegExp, message: string }[]} */
export const FORBIDDEN_PATTERNS = [
  { id: 'chatgpt-link', re: /(?:chat\.openai\.com|chatgpt\.com\/(?:c|share)\/)/i, message: 'link to a ChatGPT conversation' },
  { id: 'chatgpt-citation', re: /(?:oaicite|turn\d+(?:search|news|view)\d+|utm_source=chatgpt\.com)/i, message: 'ChatGPT citation residue' },
  { id: 'ref-placeholder', re: /\bREF\s*\[\^?\s*\d+\s*\^?\]|\[\^\s*\d+\s*\^\]/i, message: 'REF [^n^] citation placeholder' },
  { id: 'control-char', re: /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/, message: 'control character' },
  { id: 'escaped-html', re: /\\"|class=\\|src=\\/, message: 'backslash-escaped HTML' },
  {
    id: 'raw-html',
    re: /<\/?(?:div|span|section|figure|figcaption|font|style|script|iframe|button|svg|form|input)\b/i,
    message: 'raw HTML element (use Markdown)',
  },
  { id: 'html-attr', re: /\s(?:class|style|data-[a-z-]+)\s*=\s*["']/i, message: 'HTML class/style/data-* attribute' },
  { id: 'as-an-ai', re: /\bas an AI(?: language model)?\b/i, message: '"As an AI" residue' },
  { id: 'wp-markup', re: /wp-block-|wp-image-|<!--\s*\/?wp:/i, message: 'WordPress block markup' },
  { id: 'wp-hotlink', re: /cms\.curosee\.com\/wp-content/i, message: 'hotlinked WordPress media' },
  { id: 'literal-asterisks', re: /\\\*\\\*/, message: 'literal ** (Markdown bold typed as text, shown as asterisks)' },
  {
    id: 'truncated-source',
    re: /^(?:\[\^[^\]]+\]:|[-*] ).*[‘“«„‹(\[]\s*$/,
    message: 'footnote/source entry ends in an opening quote or bracket (truncated reference)',
  },
  { id: 'stray-quote-line', re: /^(?:[«»"“”‘’„‹›`]|\\`)(?:\s*(?:[«»"“”‘’„‹›`]|\\`))*\s*$/, message: 'line with only quote marks/backticks (paste residue)' },
];

/** Warnings only (they may be legitimate, e.g. legal drafts with [PLACEHOLDERS]). */
export const SUSPICIOUS_PATTERNS = [
  { id: 'placeholder', re: /\[(?:PLACEHOLDER|TODO|TBD|INSERT)[^\]]*\]/, message: 'placeholder text' },
  { id: 'ellipsis-excerpt', re: /\[(?:…|\.\.\.|&hellip;)\]/, message: 'WordPress excerpt ellipsis [...]' },
  {
    id: 'citation-template',
    re: /\\?\[(?:Titre de l['’]article|Title of (?:the )?article|Título del artículo|عنوان المقال|عنوان مقاله)\\?\]/i,
    message: 'citation template placeholder (fill in or remove the reference)',
  },
  { id: 'html-entity', re: /&(?:nbsp|rsquo|lsquo|hellip|amp|quot|#\d+|#x[0-9a-f]+);/i, message: 'HTML entity (use the character)' },
];

/**
 * @param {string} text
 * @param {{ id: string, re: RegExp, message: string }[]} patterns
 */
export function findPatterns(text, patterns) {
  /** @type {{ id: string, message: string, line: number, excerpt: string }[]} */
  const hits = [];
  const lines = text.split('\n');
  for (const p of patterns) {
    for (let i = 0; i < lines.length; i++) {
      const m = p.re.exec(lines[i]);
      if (m) {
        const start = Math.max(0, m.index - 20);
        hits.push({ id: p.id, message: p.message, line: i + 1, excerpt: lines[i].slice(start, m.index + 40).replace(/[\u0000-\u001F]/g, '�') });
      }
    }
  }
  return hits;
}
