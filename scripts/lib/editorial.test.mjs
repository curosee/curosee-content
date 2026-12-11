import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ASSET_PAGES } from './config.mjs';
import { checkEditorial, countWords, parsePlan, PLAN_COLUMNS, PLAN_FILE } from './editorial.mjs';

const words = (n) => Array.from({ length: n }, () => 'word').join(' ');
const doc = (name) => readFileSync(new URL(`../../docs/editorial/${name}`, import.meta.url), 'utf8');

/** A valid row for a new article; override what the test is about. */
const row = (extra = {}) => ({
  n: '1',
  topic: 'Social media',
  slug: 'is-app-safe',
  title: 'Is the app safe?',
  format: 'straight-answer',
  status: 'published',
  sensitive: '',
  wave: '3+',
  languages: 'en',
  main_query: 'is app safe for kids',
  leads_to: '/tools/media-plan; /courses/clear-cache',
  owner: '',
  review_by: '',
  origin: 'new',
  ...extra,
});

const GOOD_BODY = `${words(500)}[^1] See the [media plan](/tools/media-plan).\n\n[^1]: Doe (2025). https://doi.org/10.1/x`;
const FP = '0123456789abcdef';
const FP_AR = 'aaaabbbbccccdddd';

const article = (extra = {}) => ({
  key: 'is-app-safe',
  locale: 'en',
  sourceLocale: 'en',
  file: 'content/articles/is-app-safe/index.en.md',
  published: true,
  body: GOOD_BODY,
  fingerprint: FP,
  ...extra,
});

const HEAD = ['| Check | Verdict | Text | By | Date |', '| --- | --- | --- | --- | --- |'];
const line = (check, { verdict = 'pass', text = FP, by = `agent for ${check}` } = {}) => `| ${check} | ${verdict} | ${text} | ${by} | 2026-12-16 |`;
const record = (rows) => ['# is-app-safe', '', '## Verdicts', '', ...HEAD, ...Object.entries(rows).map(([c, o]) => line(c, o)), ''].join('\n');
const who = (by) => ({ verdict: '', text: '', ...(by ? { by } : {}) });
const PASSED = { Writer: who(), Sources: {}, 'Quality and safety': {}, Advisor: {} };
const ARABIC = { 'Translator ar': who(), 'Language ar': { text: FP_AR } };

const check = (over = {}) =>
  checkEditorial({ plan: [row()], articles: [article()], reviews: { 'is-app-safe': record(PASSED) }, today: '2026-12-16', ...over });
const messages = (issues, level) => issues.filter((i) => i.level === level).map((i) => i.message);
const errors = (over) => messages(check(over), 'error');
const warnings = (over) => messages(check(over), 'warning');
/** Errors for a record made of these rows (or this text). */
const reviewed = (rows, over = {}) => errors({ reviews: { 'is-app-safe': typeof rows === 'string' ? rows : record(rows) }, ...over });

test('a planned, reviewed, sourced and linked new article passes', () => {
  assert.deepEqual(check(), []);
});

// ---------------------------------------------------------------------------------------------
// The plan.

test('duplicate slugs and main queries are errors', () => {
  const twins = [row({ status: 'planned' }), row({ n: '2', status: 'planned', main_query: ' Is  App safe for KIDS ' })];
  const found = errors({ plan: twins, articles: [], reviews: {} });
  assert.equal(found.length, 2, found.join('\n'));
  assert.match(found[0], /slug "is-app-safe" is listed twice/);
  assert.match(found[1], /main_query "is app safe for kids" is already used by is-app-safe/);
});

test('an empty main query and unknown values are errors', () => {
  const bad = row({ status: 'done', format: 'essay', origin: 'old', sensitive: 'maybe', languages: 'en de', main_query: '', review_by: 'spring' });
  const found = errors({ plan: [bad], articles: [], reviews: {} }).join('\n');
  for (const field of ['status', 'format', 'origin', 'sensitive', 'languages', 'main_query', 'review_by']) assert.match(found, new RegExp(`is-app-safe: ${field} `));
});

test('leads_to may only name pages we have', () => {
  const plan = [row({ status: 'planned', leads_to: '/tools/media-plan; /print/bingo' })];
  assert.deepEqual(errors({ plan, articles: [], reviews: {} }), ['is-app-safe: leads_to "/print/bingo" is not a page we have (docs/editorial/editorial-line.md)']);
});

test('a published article missing from the plan is one error, not one per language', () => {
  const extra = { key: 'surprise', file: 'content/articles/surprise/index.en.md' };
  const found = check({ articles: [article(), article(extra), article({ ...extra, locale: 'fr' })] });
  assert.equal(found.length, 1);
  assert.deepEqual(found[0], { level: 'error', file: extra.file, message: `published but not listed in ${PLAN_FILE}` });
});

test('a draft missing from the plan is fine', () => {
  assert.deepEqual(check({ articles: [article(), article({ key: 'idea', published: false })] }), []);
});

test('publishing is read from the article, and a disagreeing status is a warning', () => {
  assert.match(warnings({ plan: [row({ status: 'review' })] })[0], /published, but its plan status is "review"/);
  assert.match(warnings({ articles: [article({ published: false })] })[0], /plan status is "published", but no published article/);
});

test('a blocked article that is live is an error', () => {
  assert.match(errors({ plan: [row({ status: 'blocked' })] })[0], /blocked in the plan but published/);
});

test('a published article past its review date is a warning', () => {
  const plan = [row({ review_by: '2027-03-18' })];
  assert.deepEqual(check({ plan, today: '2027-03-18' }), []);
  assert.match(warnings({ plan, today: '2027-03-19' })[0], /facts were due for a re-check on 2027-03-18/);
});

test('parsePlan reads quoted fields and rejects a broken row', () => {
  const head = PLAN_COLUMNS.join(',');
  const good = '1,"Phones, rules",is-app-safe,"Say ""no""?",how-to,planned,,3+,en fr,is app safe,,,,new';
  const [first] = parsePlan(`﻿${head}\r\n${good}\r\n`);
  assert.equal(first.topic, 'Phones, rules');
  assert.equal(first.title, 'Say "no"?');
  assert.equal(first.origin, 'new');
  assert.throws(() => parsePlan(`${head}\n1,Phones, rules,is-app-safe`), /line 2 has 4 fields, expected 14/);
  assert.throws(() => parsePlan(`slug,title\na,b`), /first line must be/);
});

// ---------------------------------------------------------------------------------------------
// The review record.

test('a published new article needs a review record', () => {
  assert.deepEqual(errors({ reviews: {} }), ['no review record docs/editorial/reviews/is-app-safe.md']);
});

test("the playbook's own template never passes", () => {
  const template = /```markdown\n(# <slug>\n[\s\S]*?)```/.exec(doc('playbook.md'))?.[1];
  assert.ok(template, 'the template is in the playbook');
  const plan = [row({ sensitive: 'yes' })];
  const articles = [article(), article({ locale: 'ar', file: 'x/index.ar.md', fingerprint: FP_AR })];
  const found = reviewed(template, { plan, articles }).join('\n');
  for (const c of ['Sources', 'Quality and safety', 'Second safety', 'Advisor']) assert.match(found, new RegExp(`"${c}" is not "pass"`));
  // Even with every fingerprint and name filled in, a verdict nobody gave is not a pass.
  const filled = template.replace(/^\| (Sources|Quality and safety|Second safety|Advisor|Language ar) \| ([^|]*)\|[^\n]*$/gm, (_, c, v) => `| ${c} | ${v} | ${c === 'Language ar' ? FP_AR : FP} | a ${c} | 2026-12-16 |`);
  assert.equal(reviewed(filled, { plan, articles }).filter((m) => /is not "pass"/.test(m)).length >= 4, true);
});

test('a record without the verdict of a check fails', () => {
  const { Sources: _, ...rest } = PASSED;
  assert.deepEqual(reviewed(rest), ['review record: no "Sources" row']);
});

test('the record must show that every check passed', () => {
  assert.deepEqual(reviewed({ ...PASSED, 'Quality and safety': { verdict: 'fail: names a method' } }), ['review record: "Quality and safety" is not "pass"']);
  assert.deepEqual(reviewed({ ...PASSED, Advisor: { verdict: 'pending' } }), ['review record: "Advisor" is not "pass"']);
});

test('a second row cannot hide a failed one, whatever the order', () => {
  const failed = line('Sources', { verdict: 'fail' });
  const found = ['review record: "Sources" is not "pass"'];
  assert.deepEqual(reviewed(`${record(PASSED)}${failed}\n`), found);
  assert.deepEqual(reviewed(record(PASSED).replace(HEAD[1], `${HEAD[1]}\n${failed}`)), found);
});

test('only the Verdicts section counts, and not what is commented out', () => {
  const early = `# x\n\n## Problems\n\n${HEAD.join('\n')}\n${line('Sources', { verdict: 'fail' })}\n\n`;
  assert.deepEqual(reviewed(early + record(PASSED)), []);
  assert.deepEqual(reviewed(record(PASSED).replace('## Verdicts', '## Problems')).length, 4);
  const hidden = (a, b) => reviewed(record(PASSED).replace(line('Sources'), `${a}\n${line('Sources')}\n${b}`));
  assert.deepEqual(hidden('<!--', '-->'), ['review record: no "Sources" row']);
  assert.deepEqual(hidden('```', '```'), ['review record: no "Sources" row']);
});

test('a verdict on another version of the text does not count', () => {
  for (const c of ['Sources', 'Quality and safety', 'Advisor']) {
    for (const text of ['', 'fedcba9876543210']) {
      const found = reviewed({ ...PASSED, [c]: { text } });
      assert.equal(found.length, 1);
      assert.match(found[0], new RegExp(`"${c}" is not for this version of the text.*npm run content:hash -- is-app-safe`));
    }
  }
  assert.deepEqual(reviewed({ ...PASSED, Sources: { text: `\`${FP.toUpperCase()}\`` } }), []);
});

test('every row says who', () => {
  for (const c of Object.keys(PASSED)) {
    for (const by of [' ', '-']) assert.deepEqual(reviewed({ ...PASSED, [c]: { ...PASSED[c], by } }), [`review record: "${c}" has no name under By`]);
  }
  const { Writer: _, ...rest } = PASSED;
  assert.deepEqual(reviewed(rest), ['review record: no "Writer" row']);
});

test('nobody checks their own work', () => {
  const plan = [row({ sensitive: 'yes' })];
  const all = { ...PASSED, 'Second safety': {} };
  assert.deepEqual(reviewed(all, { plan }), []);
  const names = ['Writer', 'Sources', 'Quality and safety', 'Second safety'];
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const [a, b] = [names[i], names[j]];
      const found = reviewed({ ...all, [a]: { ...all[a], by: 'agent-1' }, [b]: { ...all[b], by: ' Agent-1 ' } }, { plan });
      assert.deepEqual(found, [`review record: "${a}" and "${b}" are the same agent (agent-1)`]);
    }
  }
});

test('a sensitive article also needs the second safety check', () => {
  const plan = [row({ sensitive: 'yes' })];
  assert.deepEqual(errors({ plan }), ['review record: no "Second safety" row']);
});

test('each published translation needs its language check, by someone who did not translate it', () => {
  const articles = [article(), article({ locale: 'ar', file: 'x/index.ar.md', fingerprint: FP_AR })];
  assert.deepEqual(errors({ articles }), ['review record: no "Translator ar" row', 'review record: no "Language ar" row']);
  assert.deepEqual(reviewed({ ...PASSED, ...ARABIC }, { articles }), []);
  assert.match(reviewed({ ...PASSED, ...ARABIC, 'Language ar': { text: FP } }, { articles })[0], /"Language ar" is not for this version/);
  const same = { 'Translator ar': who('lina'), 'Language ar': { text: FP_AR, by: 'lina' } };
  assert.deepEqual(reviewed({ ...PASSED, ...same }, { articles }), ['review record: "Translator ar" and "Language ar" are the same agent (lina)']);
});

test('an article that starts in Arabic is checked in Arabic, and English is its translation', () => {
  const articles = [article({ sourceLocale: 'ar' }), article({ locale: 'ar', sourceLocale: 'ar', file: 'x/index.ar.md', fingerprint: FP_AR })];
  const ar = { text: FP_AR };
  const rows = { Writer: who(), Sources: ar, 'Quality and safety': ar, Advisor: ar, 'Translator en': who(), 'Language en': {} };
  assert.deepEqual(reviewed(rows, { articles }), []);
});

// ---------------------------------------------------------------------------------------------
// Which articles the gate applies to.

const RESTYLED = { plan: [row({ origin: 'restyled' })] };
const bare = [article({ body: words(500) })];

test('an existing article is exempt from the record, source and link rules', () => {
  assert.deepEqual(errors({ plan: [row({ origin: 'existing' })], articles: bare, reviews: {} }), []);
});

test('an existing sensitive article needs its three safety verdicts', () => {
  const plan = [row({ origin: 'existing', sensitive: 'yes' })];
  const over = { plan, articles: [...bare, article({ locale: 'ar', file: 'x/index.ar.md' })] };
  assert.deepEqual(errors({ ...over, reviews: {} }), ['no review record docs/editorial/reviews/is-app-safe.md']);
  const rows = { 'Quality and safety': {}, 'Second safety': {}, Advisor: {} };
  assert.deepEqual(reviewed(rows, over), []);
  assert.deepEqual(reviewed({ ...rows, 'Second safety': { verdict: 'fail' } }, over), ['review record: "Second safety" is not "pass"']);
  assert.equal(reviewed({ ...rows, 'Second safety': { by: 'agent for Quality and safety' } }, over).length, 1);
});

test('a restyled article gets the full gate', () => {
  assert.deepEqual(errors({ ...RESTYLED, articles: bare, reviews: {} }).length, 3);
  assert.deepEqual(errors(RESTYLED), []);
});

test('drafts of new articles are exempt', () => {
  assert.deepEqual(errors({ plan: [row({ status: 'writing' })], articles: [article({ published: false, body: 'Notes.' })], reviews: {} }), []);
});

// ---------------------------------------------------------------------------------------------
// The text.

test('a published new article needs a footnote source that the text uses', () => {
  const link = 'See the [media plan](/tools/media-plan).';
  assert.deepEqual(errors({ articles: [article({ body: `${words(500)} ${link}` })] }), ['no footnote source']);
  assert.deepEqual(errors({ articles: [article({ body: `${words(500)} ${link}\n\n[^1]: Doe (2025). https://doi.org/10.1/x` })] }), ['no footnote source']);
});

test('every footnote has a link', () => {
  const body = (note) => [article({ body: `${GOOD_BODY.replace('[^1] See', '[^1][^2] See')}\n[^2]: ${note}` })];
  assert.deepEqual(errors({ articles: body('Doe (2025). A book.') }), ['footnote [^2] has no link']);
  assert.deepEqual(errors({ articles: body('Doe (2025). A long title\n    https://example.org/x') }), []);
});

test('a published new article needs a link to a tool, course or printable that exists', () => {
  const withLink = (href) => errors({ articles: [article({ body: `${words(500)}[^1] [x](${href})\n\n[^1]: Doe (2025). https://doi.org/10.1/x` })] });
  const bad = ['/articles/other', 'https://example.org/tools/media-plan', '/print/bingo', '/printables/coming-soon', '/tools/homework', '/courses/unknown', '/tools', '/printables'];
  for (const href of bad) assert.equal(withLink(href).length, 1, href);
  const good = ['/tools/media-plan', '/tools/media-plan/?x=1#y', '/courses/clear-cache', '/print/sticker-chart-14', '/printables/activities', '/printables/screen-free-week'];
  for (const href of good) assert.deepEqual(withLink(href), [], href);
});

test('the editorial line lists the pages the check accepts', () => {
  const text = doc('editorial-line.md');
  for (const page of ASSET_PAGES) assert.ok(text.includes(`\`${page}\``) || text.includes(`\`${page.split('/').at(-1).replace('activity-cards-', '')}\``), page);
});

test('length more than 15% outside the format is a warning, on the source language only', () => {
  const at = (n, extra = {}) => warnings({ articles: [article({ body: GOOD_BODY.replace(words(500), words(n)), ...extra })] });
  // straight-answer is 400-700 words, so 340-805 passes; the sentence with the link adds 4 words.
  assert.deepEqual(at(336), []);
  assert.deepEqual(at(801), []);
  assert.match(at(335)[0], /339 words; a straight-answer has 400-700/);
  assert.match(at(802)[0], /806 words; a straight-answer has 400-700/);
  assert.deepEqual(at(50, { locale: 'fr', sourceLocale: 'en', published: false }).filter((m) => /words/.test(m)), []);
});

test('Arabic needs fewer words to say the same thing', () => {
  const at = (n) => warnings({ plan: [row({ status: 'writing' })], articles: [article({ locale: 'ar', sourceLocale: 'ar', published: false, body: words(n) })] });
  assert.deepEqual(at(280), []);
  assert.equal(at(279).length, 1);
  assert.equal(at(806).length, 1);
});

test('the length of a draft and of an existing article is checked too', () => {
  const short = { body: words(50) };
  assert.equal(warnings({ plan: [row({ status: 'writing' })], articles: [article({ ...short, published: false })] }).length, 1);
  assert.equal(warnings({ plan: [row({ origin: 'existing' })], articles: [article(short)] }).length, 1);
});

test('countWords counts what a reader reads', () => {
  const body = [
    '## Two words',
    '',
    'Read [this link](/tools/media-plan) now.[^1]',
    '',
    '| A | B |',
    '| --- | --- |',
    '| one | two |',
    '',
    '- **bold** item',
    '',
    '![hidden alt](/media/a.webp)',
    '',
    '[^1]: Doe (2025). A long title nobody counts.',
    '    It runs on.',
  ].join('\n');
  assert.equal(countWords(body), 2 + 4 + 4 + 2);
  assert.equal(countWords('شام آماده است. می‌شود ۳ بار'), 6);
});
