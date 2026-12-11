import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkEditorial, countWords, parsePlan, PLAN_COLUMNS, PLAN_FILE } from './editorial.mjs';

const words = (n) => Array.from({ length: n }, () => 'word').join(' ');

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
  leads_to: 'tool /tools/media-plan',
  owner: '',
  review_by: '',
  origin: 'new',
  ...extra,
});

const GOOD_BODY = `${words(500)}[^1] See the [media plan](/tools/media-plan).\n\n[^1]: Doe (2025). https://doi.org/10.1/x`;

const article = (extra = {}) => ({
  key: 'is-app-safe',
  locale: 'en',
  sourceLocale: 'en',
  file: 'content/articles/is-app-safe/index.en.md',
  published: true,
  body: GOOD_BODY,
  ...extra,
});

const record = (verdicts) =>
  ['| Check | Verdict | By | Date |', '| --- | --- | --- | --- |', ...Object.entries(verdicts).map(([k, v]) => `| ${k} | ${v} | agent | 2026-12-16 |`)].join('\n');
const PASSED = record({ Sources: 'pass', 'Quality and safety': 'pass', Advisor: 'pass' });

const check = (over = {}) =>
  checkEditorial({ plan: [row()], articles: [article()], reviews: { 'is-app-safe': PASSED }, today: '2026-12-16', ...over });
const messages = (issues, level) => issues.filter((i) => i.level === level).map((i) => i.message);
const errors = (over) => messages(check(over), 'error');
const warnings = (over) => messages(check(over), 'warning');

test('a planned, reviewed, sourced and linked new article passes', () => {
  assert.deepEqual(check(), []);
});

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

test('a published new article needs a review record', () => {
  assert.deepEqual(errors({ reviews: {} }), ['no review record docs/editorial/reviews/is-app-safe.md']);
});

test('the record must show that every check passed', () => {
  const failed = record({ Sources: 'pass', 'Quality and safety': 'fail: names a method', Advisor: 'pass' });
  assert.deepEqual(errors({ reviews: { 'is-app-safe': failed } }), ['review record: "Quality and safety" is not "pass"']);
});

test('a sensitive article also needs the second safety check', () => {
  const plan = [row({ sensitive: 'yes' })];
  assert.deepEqual(errors({ plan }), ['review record: "Second safety" is not "pass"']);
  const both = record({ Sources: 'pass', 'Quality and safety': 'pass', 'Second safety': 'pass', Advisor: 'pass' });
  assert.deepEqual(errors({ plan, reviews: { 'is-app-safe': both } }), []);
});

test('each published translation needs its language check', () => {
  const articles = [article(), article({ locale: 'ar', file: 'x/index.ar.md' })];
  assert.deepEqual(errors({ articles }), ['review record: "Language ar" is not "pass"']);
  const withArabic = `${PASSED}\n| Language ar | pass | agent | 2026-12-16 |`;
  assert.deepEqual(errors({ articles, reviews: { 'is-app-safe': withArabic } }), []);
});

test('a published new article needs a footnote source that the text uses', () => {
  const link = 'See the [media plan](/tools/media-plan).';
  assert.deepEqual(errors({ articles: [article({ body: `${words(500)} ${link}` })] }), ['no footnote source']);
  assert.deepEqual(errors({ articles: [article({ body: `${words(500)} ${link}\n\n[^1]: Doe (2025).` })] }), ['no footnote source']);
});

test('a published new article needs a link to a tool, course or printable', () => {
  const withLink = (href) => errors({ articles: [article({ body: `${words(500)}[^1] [x](${href})\n\n[^1]: Doe (2025).` })] });
  for (const href of ['/articles/other', 'https://example.org/tools/x', '/toolsmith']) assert.equal(withLink(href).length, 1, href);
  for (const href of ['/tools/media-plan', '/courses/clear-cache', '/printables', '/print/sticker-chart-14']) assert.deepEqual(withLink(href), [], href);
});

test('existing articles are exempt from the record, source and link rules', () => {
  assert.deepEqual(errors({ plan: [row({ origin: 'existing' })], articles: [article({ body: words(500) })], reviews: {} }), []);
});

test('drafts of new articles are exempt too', () => {
  assert.deepEqual(errors({ plan: [row({ status: 'writing' })], articles: [article({ published: false, body: 'Notes.' })], reviews: {} }), []);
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

test('the length of a draft and of an existing article is checked too', () => {
  const short = { body: words(50) };
  assert.equal(warnings({ plan: [row({ status: 'writing' })], articles: [article({ ...short, published: false })] }).length, 1);
  assert.equal(warnings({ plan: [row({ origin: 'existing' })], articles: [article(short)] }).length, 1);
});

test('a published article past its review date is a warning', () => {
  const plan = [row({ review_by: '2027-03-18' })];
  assert.deepEqual(check({ plan, today: '2027-03-18' }), []);
  assert.match(warnings({ plan, today: '2027-03-19' })[0], /facts were due for a re-check on 2027-03-18/);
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

test('parsePlan reads quoted fields and rejects a broken row', () => {
  const head = PLAN_COLUMNS.join(',');
  const line = '1,"Phones, rules",is-app-safe,"Say ""no""?",how-to,planned,,3+,en fr,is app safe,,,,new';
  const [first] = parsePlan(`﻿${head}\r\n${line}\r\n`);
  assert.equal(first.topic, 'Phones, rules');
  assert.equal(first.title, 'Say "no"?');
  assert.equal(first.origin, 'new');
  assert.throws(() => parsePlan(`${head}\n1,Phones, rules,is-app-safe`), /line 2 has 4 fields, expected 14/);
  assert.throws(() => parsePlan(`slug,title\na,b`), /first line must be/);
});
