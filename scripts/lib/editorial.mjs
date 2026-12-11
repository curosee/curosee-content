// Checks for the editorial program: docs/editorial/plan.csv against the articles and their review records.
// The rules are written in docs/editorial/ (editorial-line.md, playbook.md).
import { ASSET_PAGES, DATE_RE, LOCALES } from './config.mjs';
import { footnotes } from './lint.mjs';

export const PLAN_FILE = 'docs/editorial/plan.csv';
export const REVIEWS_DIR = 'docs/editorial/reviews';

export const PLAN_COLUMNS = [
  'n',
  'topic',
  'slug',
  'title',
  'format',
  'status',
  'sensitive',
  'wave',
  'languages',
  'main_query',
  'leads_to',
  'owner',
  'review_by',
  'origin',
];

/** Words a reader reads, per format. Outside by more than LENGTH_MARGIN: warning. */
export const FORMATS = {
  'main-guide': [1200, 1800],
  'straight-answer': [400, 700],
  'how-to': [400, 800],
  research: [700, 1000],
  kit: [300, 600],
};
export const LENGTH_MARGIN = 0.15;
/** Extra margin below the minimum: Arabic says the same thing in fewer words. */
const SHORTER = { ar: 0.15 };
export const STATUSES = ['planned', 'writing', 'review', 'published', 'blocked'];

/**
 * Who may publish what (docs/editorial/playbook.md → Record).
 * - `existing`: an article from before the program. Exempt, unless it is sensitive: then its safety verdicts.
 * - `new`, `restyled` (an existing article rewritten to the editorial line): everything.
 */
export const ORIGINS = ['new', 'existing', 'restyled'];

/** Checks that must be made by different agents. */
const INDEPENDENT = ['Writer', 'Sources', 'Quality and safety', 'Second safety'];

const FOOTNOTE_RE = /^\[\^([^\]\s]+)\]:(.*(?:\n[ \t]+\S.*)*)/gm;

/**
 * Rows of plan.csv. Throws on a wrong header or a row with the wrong number of fields (usually an unquoted comma).
 * @param {string} text
 * @returns {Record<string, string>[]}
 */
export function parsePlan(text) {
  const [head, ...rows] = parseCsv(text.replace(/^﻿/, ''));
  if (head?.fields.join(',') !== PLAN_COLUMNS.join(',')) throw new Error(`the first line must be ${PLAN_COLUMNS.join(',')}`);
  return rows.map(({ fields, line }) => {
    if (fields.length !== PLAN_COLUMNS.length) {
      throw new Error(`line ${line} has ${fields.length} fields, expected ${PLAN_COLUMNS.length} (put a field that contains a comma in "quotes")`);
    }
    return Object.fromEntries(PLAN_COLUMNS.map((c, i) => [c, fields[i].trim()]));
  });
}

/** Minimal CSV: "quoted, fields", doubled quotes, LF or CRLF. Blank lines are skipped. */
function parseCsv(text) {
  /** @type {{ fields: string[], line: number }[]} */
  const rows = [];
  let fields = [''];
  let quoted = false;
  let line = 1;
  let start = 1;
  const endRow = () => {
    if (fields.length > 1 || fields[0] !== '') rows.push({ fields, line: start });
    fields = [''];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\n') line++;
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        fields[fields.length - 1] += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && c === ',') fields.push('');
    else if (!quoted && c === '\n') {
      endRow();
      start = line;
    } else if (quoted || c !== '\r') fields[fields.length - 1] += c;
  }
  endRow();
  return rows;
}

/** Words of a Markdown body, without footnotes, image alt text and markup. */
export function countWords(body) {
  return body
    .replace(FOOTNOTE_RE, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[\^[^\]]+\]/g, '')
    .replace(/\]\([^)]*\)/g, ']')
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

const normalizeQuery = (q) => q.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

const pagesOf = (leadsTo) => leadsTo.split(';').map((p) => p.trim()).filter(Boolean);

/**
 * Rows of the "## Verdicts" section of a review record: | Check | Verdict | Text | By | Date |.
 * @returns {Map<string, { verdict: string, text: string, by: string }[]>} check name in lower case → its rows
 */
function verdicts(record) {
  const rows = new Map();
  const visible = record.replace(/<!--[\s\S]*?(?:-->|$)/g, '').replace(/^(```|~~~)[\s\S]*?(?:^\1|(?![\s\S]))/gm, '');
  let inside = false;
  for (const line of visible.split('\n')) {
    const heading = /^##?\s+(.*?)\s*$/.exec(line);
    if (heading) inside = heading[1].toLowerCase() === 'verdicts';
    if (!inside || !line.trim().startsWith('|')) continue;
    const [, check = '', verdict = '', text = '', by = ''] = line.trim().split('|').map((c) => c.replace(/`/g, '').trim().toLowerCase());
    rows.set(check, [...(rows.get(check) ?? []), { verdict, text, by }]);
  }
  return rows;
}

/**
 * What is wrong with a review record. `source` and `translations` are the published article's files.
 * @returns {string[]}
 */
function recordProblems(record, { slug, full, sensitive, source, translations }) {
  const problems = [];
  const rows = verdicts(record);
  /** Agents named in the rows of a check. */
  const agents = (check) => new Set((rows.get(check.toLowerCase()) ?? []).map((r) => r.by).filter(Boolean));

  /** @param {string} check @param {string} [fingerprint] of the checked text; none for a row that only says who wrote */
  const need = (check, fingerprint) => {
    const found = rows.get(check.toLowerCase());
    if (!found) return problems.push(`no "${check}" row`);
    if (fingerprint !== undefined) {
      if (found.some((r) => r.verdict !== 'pass')) return problems.push(`"${check}" is not "pass"`);
      if (found.some((r) => r.text !== fingerprint)) problems.push(`"${check}" is not for this version of the text (npm run content:hash -- ${slug})`);
    }
    if (found.some((r) => !/[\p{L}\p{N}]/u.test(r.by))) problems.push(`"${check}" has no name under By`);
  };
  const apart = (a, b) => {
    for (const by of agents(a)) if (agents(b).has(by)) problems.push(`"${a}" and "${b}" are the same agent (${by})`);
  };

  if (full) {
    need('Writer');
    need('Sources', source.fingerprint);
  }
  need('Quality and safety', source.fingerprint);
  if (sensitive) need('Second safety', source.fingerprint);
  if (full) {
    for (const t of translations) {
      need(`Translator ${t.locale}`);
      need(`Language ${t.locale}`, t.fingerprint);
      apart(`Translator ${t.locale}`, `Language ${t.locale}`);
    }
  }
  need('Advisor', source.fingerprint);
  INDEPENDENT.forEach((a, i) => INDEPENDENT.slice(i + 1).forEach((b) => apart(a, b)));
  return problems;
}

/**
 * @param {{
 *   plan: Record<string, string>[],
 *   articles: { key: string, locale: string, sourceLocale: string, file: string, published: boolean, body: string, fingerprint: string }[],
 *   reviews: Record<string, string>,
 *   today?: string,
 * }} input `reviews`: slug → text of its review record; `fingerprint`: textFingerprint() of the file
 * @returns {{ level: 'error' | 'warning', file: string, message: string }[]}
 */
export function checkEditorial({ plan, articles, reviews, today = new Date().toISOString().slice(0, 10) }) {
  /** @type {{ level: 'error' | 'warning', file: string, message: string }[]} */
  const issues = [];
  const error = (file, message) => issues.push({ level: 'error', file, message });
  const warn = (file, message) => issues.push({ level: 'warning', file, message });

  // The plan itself.
  /** @type {Map<string, Record<string, string>>} */
  const bySlug = new Map();
  /** @type {Map<string, string>} main query → slug */
  const queries = new Map();
  for (const row of plan) {
    const bad = (field, want) => error(PLAN_FILE, `${row.slug}: ${field} "${row[field]}" must be ${want}`);
    if (bySlug.has(row.slug)) error(PLAN_FILE, `slug "${row.slug}" is listed twice`);
    else bySlug.set(row.slug, row);
    const query = normalizeQuery(row.main_query);
    if (!query) bad('main_query', 'the question this article answers');
    else if (queries.has(query)) error(PLAN_FILE, `${row.slug}: main_query "${query}" is already used by ${queries.get(query)}`);
    else queries.set(query, row.slug);
    if (!Object.hasOwn(FORMATS, row.format)) bad('format', `one of ${Object.keys(FORMATS).join(', ')}`);
    if (!STATUSES.includes(row.status)) bad('status', `one of ${STATUSES.join(', ')}`);
    if (!ORIGINS.includes(row.origin)) bad('origin', `one of ${ORIGINS.join(', ')}`);
    if (!['', 'yes'].includes(row.sensitive)) bad('sensitive', 'yes or empty');
    if (row.review_by && !DATE_RE.test(row.review_by)) bad('review_by', 'YYYY-MM-DD or empty');
    if (row.languages !== 'all' && !row.languages.split(' ').every((l) => LOCALES.includes(/** @type {any} */ (l)))) {
      bad('languages', `all, or some of ${LOCALES.join(' ')}`);
    }
    for (const page of pagesOf(row.leads_to)) {
      if (ASSET_PAGES.includes(page) || page.startsWith('/courses/')) continue;
      error(PLAN_FILE, `${row.slug}: leads_to "${page}" is not a page we have (docs/editorial/editorial-line.md)`);
    }
  }

  // Courses are in another repository: the ones the plan sends readers to are the ones we know.
  const assets = new Set([...ASSET_PAGES, ...plan.flatMap((row) => pagesOf(row.leads_to))]);

  // Articles, one at a time. "Published" is what the frontmatter says, not the plan's status.
  /** @type {Map<string, typeof articles>} */
  const byKey = new Map();
  for (const a of articles) byKey.set(a.key, [...(byKey.get(a.key) ?? []), a]);

  for (const row of bySlug.values()) {
    const live = byKey.get(row.slug)?.some((a) => a.published) ?? false;
    if (live && row.status === 'blocked') error(PLAN_FILE, `${row.slug}: blocked in the plan but published`);
    else if (live && row.status !== 'published') warn(PLAN_FILE, `${row.slug}: published, but its plan status is "${row.status}"`);
    if (!live && row.status === 'published') warn(PLAN_FILE, `${row.slug}: plan status is "published", but no published article has this slug`);
    if (live && row.review_by && row.review_by < today) warn(PLAN_FILE, `${row.slug}: facts were due for a re-check on ${row.review_by}`);
  }

  for (const [key, files] of byKey) {
    const row = bySlug.get(key);
    const live = files.filter((a) => a.published);
    if (!row) {
      if (live.length) error(live[0].file, `published but not listed in ${PLAN_FILE}`);
      continue;
    }

    const source = files.find((a) => a.locale === a.sourceLocale);
    if (source && Object.hasOwn(FORMATS, row.format)) {
      const [min, max] = FORMATS[/** @type {keyof typeof FORMATS} */ (row.format)];
      const n = countWords(source.body);
      if (n < Math.round(min * (1 - LENGTH_MARGIN - (SHORTER[source.locale] ?? 0))) || n > Math.round(max * (1 + LENGTH_MARGIN))) {
        warn(source.file, `${n} words; a ${row.format} has ${min}-${max} (docs/editorial/editorial-line.md)`);
      }
    }

    const full = row.origin !== 'existing';
    const sensitive = row.sensitive === 'yes';
    if (!live.length || !(full || sensitive)) continue;

    const record = reviews[key];
    if (record === undefined) error(live[0].file, `no review record ${REVIEWS_DIR}/${key}.md`);
    else if (source) {
      const translations = live.filter((a) => a !== source);
      for (const p of recordProblems(record, { slug: key, full, sensitive, source, translations })) error(source.file, `review record: ${p}`);
    }

    if (!full) continue;
    for (const a of live) {
      const { refs, defs } = footnotes(a.body);
      if (![...defs].some((d) => refs.has(d))) error(a.file, 'no footnote source');
      for (const [, id, text] of a.body.matchAll(FOOTNOTE_RE)) if (!/https:\/\//.test(text)) error(a.file, `footnote [^${id}] has no link`);
      const links = [...a.body.matchAll(/\]\((\/[^)\s]*)/g)].map((m) => m[1].split(/[?#]/)[0].replace(/\/$/, ''));
      if (!links.some((l) => assets.has(l))) error(a.file, 'no link to a tool, course or printable (the list is in docs/editorial/editorial-line.md)');
    }
  }
  return issues;
}
