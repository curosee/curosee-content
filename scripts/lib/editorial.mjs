// Checks for the editorial program: docs/editorial/plan.csv against the articles and their review records.
// The rules are written in docs/editorial/ (editorial-line.md, playbook.md).
import { DATE_RE, LOCALES } from './config.mjs';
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
export const STATUSES = ['planned', 'writing', 'review', 'published', 'blocked'];

const ASSET_LINK_RE = /\]\(\/(?:tools|courses|printables|print)(?:[/?#][^)]*)?\)/;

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
    .replace(/^\[\^[^\]]+\]:.*(?:\n[ \t]+\S.*)*/gm, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[\^[^\]]+\]/g, '')
    .replace(/\]\([^)]*\)/g, ']')
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

const normalizeQuery = (q) => q.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

/** Verdict of a check in a review record: the second cell of the table row that starts with its name. */
function passed(record, check) {
  const row = record.split('\n').map((l) => l.split('|').map((c) => c.trim())).find((cells) => cells[1]?.toLowerCase() === check.toLowerCase());
  return row?.[2]?.toLowerCase() === 'pass';
}

/**
 * @param {{
 *   plan: Record<string, string>[],
 *   articles: { key: string, locale: string, sourceLocale: string, file: string, published: boolean, body: string }[],
 *   reviews: Record<string, string>,
 *   today?: string,
 * }} input `reviews`: slug → text of its review record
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
    if (!['new', 'existing'].includes(row.origin)) bad('origin', 'new or existing');
    if (!['', 'yes'].includes(row.sensitive)) bad('sensitive', 'yes or empty');
    if (row.review_by && !DATE_RE.test(row.review_by)) bad('review_by', 'YYYY-MM-DD or empty');
    if (row.languages !== 'all' && !row.languages.split(' ').every((l) => LOCALES.includes(/** @type {any} */ (l)))) {
      bad('languages', `all, or some of ${LOCALES.join(' ')}`);
    }
  }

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
      if (n < Math.round(min * (1 - LENGTH_MARGIN)) || n > Math.round(max * (1 + LENGTH_MARGIN))) {
        warn(source.file, `${n} words; a ${row.format} has ${min}-${max} (docs/editorial/editorial-line.md)`);
      }
    }

    if (row.origin !== 'new' || !live.length) continue;
    const record = reviews[key];
    if (record === undefined) error(live[0].file, `no review record ${REVIEWS_DIR}/${key}.md`);
    else {
      const checks = ['Sources', 'Quality and safety', ...(row.sensitive === 'yes' ? ['Second safety'] : [])];
      for (const a of live) if (a.locale !== a.sourceLocale) checks.push(`Language ${a.locale}`);
      for (const c of [...checks, 'Advisor']) if (!passed(record, c)) error(live[0].file, `review record: "${c}" is not "pass"`);
    }
    for (const a of live) {
      const { refs, defs } = footnotes(a.body);
      if (![...defs].some((d) => refs.has(d))) error(a.file, 'no footnote source');
      if (!ASSET_LINK_RE.test(a.body)) error(a.file, 'no link to a tool, course or printable (/tools, /courses, /printables or /print/<id>)');
    }
  }
  return issues;
}
