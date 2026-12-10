// Residue cleaner + HTML → Markdown converter for the WordPress migration.
//
// Handles what the launch review (docs/review/2026-12-launch/{cms,content}.md in the app repo) found:
// backslash-escaped HTML, control characters, pasted ChatGPT UI markup and data-* attributes,
// chat.openai.com links, "REF [^n^]" citation placeholders (→ GFM footnotes), WP block classes,
// hotlinked images (→ local media through a resolver), and WP/old-site links (→ app paths).
import domino from '@mixmark-io/domino';
import TurndownService from 'turndown';
import { gfm } from '@joplin/turndown-plugin-gfm';

const FN_OPEN = '';
const FN_CLOSE = '';
const TOKEN_RE = new RegExp(`${FN_OPEN}FN(\\d+)${FN_CLOSE}`, 'g');

// "REF [^1^]", "Ref [^1]", "REF[^1^]", "[^1^]"
const REF_WORD = String.raw`(?:REF|Ref|ref|Réf|Fuente|المرجع|مرجع|المصدر|مصدر|منبع|مأخذ)`;
const INLINE_REF_RE = new RegExp(
  String.raw`[ \t ]*(?:(?<![\p{L}])${REF_WORD}\.?[ \t ]*\[\^?[ \t]*(\d+)[ \t]*\^?\]|\[\^[ \t]*(\d+)[ \t]*\^\])`,
  'gu',
);
const DEF_LABEL_RE = new RegExp(
  String.raw`^[\s ]*(?:${REF_WORD}\.?[\s ]*)?\[\^?[\s ]*(\d+)[\s ]*\^?\][\s ]*[.:)\-–]?[\s ]*:?[\s ]*`,
  'u',
);
const REFERENCES_HEADING_RE =
  /^[\s ]*(?:references?|références?|referencias?|referências|bibliograph\w*|sources?|fuentes|المراجع|مراجع|المصادر|منابع|مآخذ)[\s ]*:?[\s ]*$/i;

/** A paragraph that is nothing but quote marks or backticks is paste residue. */
const PUNCT_ONLY_RE = /^[\s«»"“”‘’„‹›'`]+$/u;
const OPENING_QUOTE_RE = /[‘“«„‹(\[][\s\u00A0]*$/u;

/** Control characters seen in the data are truncated typographic characters (U+20xx → 0x00xx). */
const CONTROL_MAP = { '\u0019': "'", '\u0002': "'", '\u0018': "'", '\u001C': '"', '\u001D': '"', '\u0013': '–', '\u0014': '—' };

/**
 * String-level fixes before parsing.
 * @param {string} html
 * @returns {{ html: string, fixes: string[] }}
 */
export function preClean(html) {
  /** @type {string[]} */
  const fixes = [];
  let out = html ?? '';
  if (/\\"/.test(out)) {
    out = out.replace(/\\r\\n|\\n/g, '\n').replace(/\\t/g, ' ').replace(/\\"/g, '"').replace(/\\\//g, '/');
    fixes.push('unescaped backslash-escaped HTML');
  }
  const before = out;
  out = fixControlChars(out);
  if (out !== before) fixes.push('replaced control characters');
  return { html: out, fixes };
}

/** @param {string} text */
export function fixControlChars(text) {
  return text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, (c) => CONTROL_MAP[/** @type {keyof typeof CONTROL_MAP} */ (c)] ?? '')
    .replace(/(?<=\p{L})´(?=\p{L})/gu, "'");
}

/** Decode HTML entities and strip tags from a short string (titles, excerpts). */
export function htmlToText(html) {
  const doc = domino.createDocument(`<body>${preClean(html).html}</body>`);
  return normalizeSpace(doc.body.textContent ?? '');
}

/** @param {string} s */
export function normalizeSpace(s) {
  return s.replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * @typedef {object} ConvertOptions
 * @property {(src: string, alt: string) => string | null} [resolveImage] new src, or null to drop the image
 * @property {(href: string) => string | null} [resolveLink] new href, or null to unwrap the link (keep text)
 * @property {string} [locale] page locale (heading for sources that are never cited inline)
 */

/**
 * @param {string} rawHtml
 * @param {ConvertOptions} [options]
 */
export function convertHtml(rawHtml, options = {}) {
  const resolveImage = options.resolveImage ?? ((src) => src);
  const resolveLink = options.resolveLink ?? ((href) => href);
  /** @type {string[]} */
  const flags = [];
  /** @type {string[]} */
  const fixes = [];
  const pre = preClean(rawHtml);
  fixes.push(...pre.fixes);

  const doc = domino.createDocument(`<body>${pre.html}</body>`);
  const body = doc.body;

  // 1. Remove non-content elements and ChatGPT UI chrome.
  removeAll(body, 'script, style, noscript, iframe, button, svg, form, input, textarea, select, template, link, meta');
  // Screen-reader labels and decorative 1px ChatGPT elements: drop when they hold little text, otherwise
  // unwrap (broken pasted markup sometimes leaves real content nested inside an unclosed aria-hidden div).
  for (const el of Array.from(body.querySelectorAll('.sr-only, [aria-hidden="true"]'))) {
    if (!el.isConnected) continue;
    if (normalizeSpace(el.textContent ?? '').length <= 40 && !el.querySelector('img')) el.remove();
    else unwrap(el);
  }
  let chatCards = 0;
  for (const el of Array.from(body.querySelectorAll('div'))) {
    const cls = el.getAttribute('class') ?? '';
    if (/(^|\s)relative h-full w-full(\s|$)/.test(cls) && el.querySelector('img') && el.isConnected) {
      el.remove();
      chatCards++;
    }
  }
  if (chatCards) fixes.push(`removed ${chatCards} ChatGPT citation card(s)`);
  if (body.querySelector('[data-message-author-role], [data-testid^="conversation-turn"], .agent-turn, .text-token-text-primary')) {
    fixes.push('unwrapped pasted ChatGPT UI markup');
  }

  // 2. ChatGPT links and footnote back-references.
  let chatLinks = 0;
  for (const a of Array.from(body.querySelectorAll('a'))) {
    const href = a.getAttribute('href') ?? '';
    const isChat = /chat\.openai\.com|chatgpt\.com\/(c|share)\//i.test(href);
    const isBackref = a.hasAttribute('data-footnote-backref') || /data-footnote-backref/.test(a.getAttribute('class') ?? '');
    const isEmptyRef = a.hasAttribute('data-footnote-ref') && !normalizeSpace(a.textContent ?? '');
    if (isChat) chatLinks++;
    if (isBackref || isEmptyRef || (isChat && /^[\s↩]*$/.test(a.textContent ?? ''))) a.remove();
    else if (isChat) unwrap(a);
  }
  if (chatLinks) fixes.push(`dropped ${chatLinks} chat.openai.com link(s)`);

  // 3. Footnote definitions ("REF [^n^]. Author (year) ..." blocks), possibly inside section.footnotes.
  /** @type {Map<number, string>} */
  const definitions = new Map();
  const defBlocks = [];
  for (const el of Array.from(body.querySelectorAll('p, li, div, h4, h5, h6'))) {
    if (el.querySelector('p, li, div, ul, ol, table')) continue; // leaf blocks only
    const text = el.textContent ?? '';
    if (DEF_LABEL_RE.test(text)) defBlocks.push(el);
  }
  // A definition cut off mid-title (pasted across two ChatGPT messages) continues in the next, unlabelled
  // block: "REF [^2^]. Author (2021). **Title to ‘" + "‘Rest of title**. Link". Join the two halves.
  let mergedDefs = 0;
  for (const el of defBlocks) {
    if (!looksTruncated(el.textContent ?? '')) continue;
    const next = nextLeafBlock(el);
    if (!next || !['P', 'LI', 'DIV'].includes(next.tagName) || DEF_LABEL_RE.test(next.textContent ?? '')) continue;
    joinBlocks(el, next);
    removeWithEmptyAncestors(next);
    mergedDefs++;
  }
  if (mergedDefs) fixes.push(`joined ${mergedDefs} reference(s) split across pasted blocks`);
  const labels = defBlocks.map((el) => Number(DEF_LABEL_RE.exec(el.textContent ?? '')?.[1]));
  const duplicatedLabels = new Set(labels).size !== labels.length;
  if (duplicatedLabels) flags.push('reference list had duplicate numbers; renumbered by order (verify)');
  defBlocks.forEach((el, i) => {
    const n = duplicatedLabels ? i + 1 : labels[i];
    stripLeadingLabel(el);
    const md = inlineMarkdown(el.innerHTML, { resolveLink });
    const meaningful = md.replace(/[\s:.\-–]/g, '');
    if (!meaningful) flags.push(`citation ${n} has no source text`);
    else if (!definitions.has(n)) definitions.set(n, md);
    const heading = previousBlock(el);
    if (heading && i === 0 && REFERENCES_HEADING_RE.test(heading.textContent ?? '')) heading.remove();
    removeWithEmptyAncestors(el);
  });
  // WP/GFM footnote sections without REF labels (li id="user-content-fn-N").
  for (const li of Array.from(body.querySelectorAll('section.footnotes li, section[data-footnotes] li'))) {
    const n = Number((li.getAttribute('id') ?? '').match(/fn-?(\d+)/)?.[1]);
    const md = inlineMarkdown(li.innerHTML, { resolveLink });
    if (n && md.trim() && !definitions.has(n)) definitions.set(n, md);
    removeWithEmptyAncestors(li);
  }
  for (const section of Array.from(body.querySelectorAll('section.footnotes, section[data-footnotes]'))) {
    const heading = previousBlock(section);
    if (heading && REFERENCES_HEADING_RE.test(heading.textContent ?? '')) heading.remove();
    section.remove();
  }
  // Unlabelled reference list (<ol>/<ul> or plain paragraphs after a "References" heading): when the text
  // cites numbers that have no labelled definition, match the list items by order.
  const cited = new Set();
  for (const m of (body.textContent ?? '').matchAll(INLINE_REF_RE)) cited.add(Number(m[1] ?? m[2]));
  const missingNums = [...cited].filter((n) => !definitions.has(n));
  if (missingNums.length) {
    const heading = Array.from(body.querySelectorAll('h2, h3, h4, p')).find((el) => REFERENCES_HEADING_RE.test(el.textContent ?? ''));
    if (heading) {
      const items = [];
      let sib = nextBlock(heading);
      while (sib && !/^H[1-6]$/.test(sib.tagName)) {
        if (sib.tagName === 'OL' || sib.tagName === 'UL') items.push(...Array.from(sib.children).filter((c) => c.tagName === 'LI'));
        else if (sib.tagName === 'P' && normalizeSpace(sib.textContent ?? '')) items.push(sib);
        sib = sib.nextElementSibling;
      }
      if (items.length && items.length >= Math.max(...missingNums)) {
        items.forEach((item, i) => {
          if (!definitions.has(i + 1)) {
            const md = inlineMarkdown(item.innerHTML, { resolveLink });
            if (md.replace(/[\s:.\-–]/g, '')) definitions.set(i + 1, md);
          }
        });
        for (const item of items) removeWithEmptyAncestors(item);
        heading.remove();
        fixes.push('matched an unlabelled reference list to citation numbers by order');
      }
    }
  }
  // A "References" heading left directly above nothing.
  for (const el of Array.from(body.querySelectorAll('h2, h3, h4, p'))) {
    if (REFERENCES_HEADING_RE.test(el.textContent ?? '') && !nextBlock(el)) el.remove();
  }

  // 4. Inline citation markers → tokens (turned into [^n] after Markdown conversion).
  forEachTextNode(body, (node) => {
    const value = node.nodeValue ?? '';
    if (INLINE_REF_RE.test(value)) {
      INLINE_REF_RE.lastIndex = 0;
      node.nodeValue = value.replace(INLINE_REF_RE, (_m, a, b) => `${FN_OPEN}FN${a ?? b}${FN_CLOSE}`);
    }
    INLINE_REF_RE.lastIndex = 0;
  });
  // GFM-style refs <sup><a href="#user-content-fn-1">1</a></sup>
  for (const a of Array.from(body.querySelectorAll('a[href*="#user-content-fn"], a[href^="#fn"]'))) {
    const n = (a.getAttribute('href') ?? '').match(/fn-?(\d+)/)?.[1];
    const sup = a.parentElement?.tagName === 'SUP' ? a.parentElement : a;
    if (n) sup.replaceWith(doc.createTextNode(`${FN_OPEN}FN${n}${FN_CLOSE}`));
  }

  // 5. Images and links.
  let droppedImages = 0;
  for (const img of Array.from(body.querySelectorAll('img'))) {
    const src = img.getAttribute('src') ?? img.getAttribute('data-src') ?? '';
    const alt = normalizeSpace(img.getAttribute('alt') ?? '');
    const next = src ? resolveImage(src, alt) : null;
    if (!next) {
      droppedImages++;
      const figure = img.closest('figure');
      if (figure && figure.querySelectorAll('img').length === 1) figure.remove();
      else img.remove();
      continue;
    }
    for (const attr of Array.from(img.attributes).map((x) => x.name)) img.removeAttribute(attr);
    img.setAttribute('src', next);
    img.setAttribute('alt', alt);
  }
  if (droppedImages) flags.push(`dropped ${droppedImages} image(s) without a usable source`);
  for (const a of Array.from(body.querySelectorAll('a'))) {
    const href = (a.getAttribute('href') ?? '').trim();
    const next = href && !/^(javascript|mailto:$)/i.test(href) ? resolveLink(href) : null;
    if (!next || !normalizeSpace(a.textContent ?? '') && !a.querySelector('img')) {
      unwrap(a);
      continue;
    }
    for (const attr of Array.from(a.attributes).map((x) => x.name)) a.removeAttribute(attr);
    a.setAttribute('href', next);
  }

  // 6. Drop every remaining attribute except on links/images, and unwrap layout wrappers.
  for (const el of Array.from(body.querySelectorAll('*'))) {
    if (el.tagName === 'A' || el.tagName === 'IMG') continue;
    const keep = el.tagName === 'TD' || el.tagName === 'TH' ? ['colspan', 'rowspan'] : [];
    for (const attr of Array.from(el.attributes).map((x) => x.name)) if (!keep.includes(attr)) el.removeAttribute(attr);
  }
  for (const el of Array.from(body.querySelectorAll('span, font, section, article, main, header, footer'))) unwrap(el);
  // Paste residue: a paragraph holding only quote marks or backticks (e.g. "« `" after a reference list).
  let strayPunct = 0;
  for (const el of Array.from(body.querySelectorAll('p, div'))) {
    if (!el.isConnected || el.querySelector('img')) continue;
    const text = normalizeSpace(el.textContent ?? '');
    if (text && PUNCT_ONLY_RE.test(text)) {
      removeWithEmptyAncestors(el);
      strayPunct++;
    }
  }
  if (strayPunct) fixes.push(`removed ${strayPunct} quote/backtick-only paragraph(s)`);

  const markdown = postProcess(turndown().turndown(body.innerHTML), definitions, flags, options.locale ?? 'en');
  return { markdown, flags, fixes };
}

const SOURCES_HEADING = { en: 'Sources', fr: 'Sources', es: 'Fuentes', ar: 'المصادر', fa: 'منابع' };

/** @param {string} md @param {Map<number, string>} definitions @param {string[]} flags @param {string} locale */
function postProcess(md, definitions, flags, locale) {
  const used = new Set();
  const missing = new Set();
  let out = md.replace(TOKEN_RE, (_m, n) => {
    const num = Number(n);
    if (definitions.has(num)) {
      used.add(num);
      return `[^${num}]`;
    }
    missing.add(num);
    return '';
  });
  if (missing.size) flags.push(`citation marker(s) without a source removed: ${Array.from(missing).sort((a, b) => a - b).join(', ')}`);
  const unused = Array.from(definitions.keys()).filter((n) => !used.has(n));
  if (unused.length) flags.push(`source(s) never cited in the text, listed under a sources heading: ${unused.join(', ')}`);

  out = tidyMarkdown(out);
  // Unreferenced GFM footnote definitions are not rendered, so list uncited sources visibly instead.
  if (unused.length) {
    const heading = SOURCES_HEADING[/** @type {keyof typeof SOURCES_HEADING} */ (locale)] ?? SOURCES_HEADING.en;
    out = `${out}\n\n## ${heading}\n\n${unused.sort((a, b) => a - b).map((n) => `- ${definitions.get(n)}`).join('\n')}`;
  }
  const cited = Array.from(definitions.entries()).filter(([n]) => used.has(n));
  if (cited.length) {
    const defs = cited.sort((a, b) => a[0] - b[0]).map(([n, text]) => `[^${n}]: ${text}`);
    out = `${out}\n\n${defs.join('\n\n')}`;
  }
  return `${out.trim()}\n`;
}

/** @param {string} md */
export function tidyMarkdown(md) {
  return md
    .replace(/[  ]/g, ' ')
    .replace(/[ \t]+$/gm, '')
    .replace(/^[ \t]*\\?[ \t]*$/gm, '')
    .replace(/\*\*\s*\*\*/g, '')
    .replace(/(?<!\*)\*\*([\s.,;:!?]+)\*\*(?!\*)/g, '$1')
    .replace(/(?<=\S) {2,}(?=\S)/g, ' ')
    .replace(/ +([.,;!?](?:\s|$))/g, (m, p) => (/[;!?]/.test(p[0]) ? m : p))
    .replace(/^(#{1,6})[ \t]+(.*?)[ \t]*$/gm, (_m, h, t) => `${h} ${t.replace(/\*\*(.+?)\*\*/g, '$1')}`)
    .replace(/^#{1,6}[ \t]*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Convert an HTML fragment to single-paragraph Markdown (footnote definitions). */
function inlineMarkdown(html, { resolveLink }) {
  const doc = domino.createDocument(`<body>${html}</body>`);
  for (const a of Array.from(doc.body.querySelectorAll('a'))) {
    const href = (a.getAttribute('href') ?? '').trim();
    const next = href ? resolveLink(href) : null;
    if (!next || /chat\.openai\.com/i.test(next)) unwrap(a);
    else {
      for (const attr of Array.from(a.attributes).map((x) => x.name)) a.removeAttribute(attr);
      a.setAttribute('href', next);
    }
  }
  return tidyMarkdown(turndown().turndown(doc.body.innerHTML))
    .replace(/\s*\n+\s*/g, ' ')
    .replace(LITERAL_BOLD_RE, '**$1**') // "**Title**" typed as text in the pasted source
    .trim();
}

/** Markdown bold typed as literal text and escaped by Turndown: \\*\\*Title\\*\\* */
const LITERAL_BOLD_RE = /\\\*\\\*(?=\S)(.+?)(?<=\S)\\\*\\\*/g;

/** A definition whose text ends in an opening quote/bracket or has an unpaired literal "**". */
function looksTruncated(text) {
  const t = normalizeSpace(text);
  return OPENING_QUOTE_RE.test(t) || (t.match(/\*\*/g) ?? []).length % 2 === 1;
}

/** Append block `b`'s content to block `a`, dropping a duplicated opening quote at the seam. */
function joinBlocks(a, b) {
  const tailNodes = [];
  forEachTextNode(a, (n) => tailNodes.push(n));
  const headNodes = [];
  forEachTextNode(b, (n) => headNodes.push(n));
  const tail = tailNodes.findLast((n) => normalizeSpace(n.nodeValue ?? ''));
  const head = headNodes.find((n) => normalizeSpace(n.nodeValue ?? ''));
  const opener = tail && OPENING_QUOTE_RE.test(tail.nodeValue ?? '') ? (tail.nodeValue ?? '').trimEnd().slice(-1) : null;
  if (tail && opener) tail.nodeValue = (tail.nodeValue ?? '').trimEnd();
  if (head && opener) {
    const v = (head.nodeValue ?? '').trimStart();
    head.nodeValue = v.startsWith(opener) ? v.slice(opener.length) : v;
  }
  if (!opener) a.appendChild(a.ownerDocument.createTextNode(' '));
  while (b.firstChild) a.appendChild(b.firstChild);
}

/** @returns {TurndownService} */
function turndown() {
  const td = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '_',
    strongDelimiter: '**',
    linkStyle: 'inlined',
  });
  td.use(gfm);
  td.addRule('figure', {
    filter: 'figure',
    replacement: (_content, node) => {
      const el = /** @type {HTMLElement} */ (node);
      const img = el.querySelector('img');
      const caption = normalizeSpace(el.querySelector('figcaption')?.textContent ?? '');
      if (!img) return caption ? `\n\n${caption}\n\n` : '';
      const md = `![${escapeAlt(img.getAttribute('alt') ?? '')}](${img.getAttribute('src')})`;
      return `\n\n${md}${caption ? `\n\n_${caption}_` : ''}\n\n`;
    },
  });
  td.addRule('h1-to-h2', { filter: 'h1', replacement: (content) => `\n\n## ${content}\n\n` });
  td.addRule('cite', { filter: 'cite', replacement: (content) => (content.trim() ? `_${content.trim()}_` : '') });
  td.addRule('punctuation-emphasis', {
    filter: (node) => ['STRONG', 'B', 'EM', 'I'].includes(node.nodeName) && /^[\s\p{P}]*$/u.test(node.textContent ?? ''),
    replacement: (content) => content,
  });
  return td;
}

/** @param {string} s */
function escapeAlt(s) {
  return normalizeSpace(s).replace(/([[\]])/g, '\\$1');
}

/** @param {Element} root @param {string} selector */
function removeAll(root, selector) {
  for (const el of Array.from(root.querySelectorAll(selector))) if (el.isConnected) el.remove();
}

/** @param {Element} el */
function unwrap(el) {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) parent.insertBefore(el.firstChild, el);
  el.remove();
}

/** @param {Element} el */
function removeWithEmptyAncestors(el) {
  let parent = el.parentElement;
  el.remove();
  while (parent && parent.tagName !== 'BODY' && !normalizeSpace(parent.textContent ?? '') && !parent.querySelector('img')) {
    const next = parent.parentElement;
    parent.remove();
    parent = next;
  }
}

/** Remove the "REF [^n^]." label from the start of a definition block (may span several text nodes). */
function stripLeadingLabel(el) {
  const nodes = [];
  forEachTextNode(el, (n) => nodes.push(n));
  let combined = '';
  for (const n of nodes) combined += n.nodeValue ?? '';
  const m = DEF_LABEL_RE.exec(combined);
  if (!m) return;
  let toRemove = m[0].length;
  for (const n of nodes) {
    if (toRemove <= 0) break;
    const v = n.nodeValue ?? '';
    const cut = Math.min(v.length, toRemove);
    n.nodeValue = v.slice(cut);
    toRemove -= cut;
  }
}

/** @param {Node} root @param {(n: Text) => void} fn */
function forEachTextNode(root, fn) {
  const stack = [root];
  while (stack.length) {
    const node = /** @type {Node} */ (stack.pop());
    if (node.nodeType === 3) fn(/** @type {Text} */ (node));
    else for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]);
  }
}

const BLOCK_TAGS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'TABLE', 'BLOCKQUOTE', 'FIGURE', 'SECTION']);

/** Previous non-empty block element in document order (siblings, then parent's siblings). */
function previousBlock(el) {
  let cur = el;
  while (cur && cur.tagName !== 'BODY') {
    let sib = cur.previousElementSibling;
    while (sib) {
      if (BLOCK_TAGS.has(sib.tagName) && normalizeSpace(sib.textContent ?? '')) return lastLeafBlock(sib);
      sib = sib.previousElementSibling;
    }
    cur = cur.parentElement;
  }
  return null;
}

function lastLeafBlock(el) {
  const children = Array.from(el.children).filter((c) => BLOCK_TAGS.has(c.tagName) && normalizeSpace(c.textContent ?? ''));
  return children.length && el.tagName === 'DIV' ? lastLeafBlock(children[children.length - 1]) : el;
}

/** First leaf block after `el` in document order (descends into wrapper divs). */
function nextLeafBlock(el) {
  let n = nextBlock(el);
  while (n) {
    const child = Array.from(n.children).find((c) => BLOCK_TAGS.has(c.tagName) && normalizeSpace(c.textContent ?? ''));
    if (!child) break;
    n = child;
  }
  return n;
}

function nextBlock(el) {
  let cur = el;
  while (cur && cur.tagName !== 'BODY') {
    let sib = cur.nextElementSibling;
    while (sib) {
      if (normalizeSpace(sib.textContent ?? '') || sib.querySelector('img')) return sib;
      sib = sib.nextElementSibling;
    }
    cur = cur.parentElement;
  }
  return null;
}
