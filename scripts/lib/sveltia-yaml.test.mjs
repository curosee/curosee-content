import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import { sveltiaYaml } from './sveltia-yaml.mjs';
import { parseFrontmatter, stringifyFrontmatter, stringifyYamlFile } from './frontmatter.mjs';

const load = (text) => yaml.load(text, { schema: yaml.CORE_SCHEMA });
const fixture = (name) => readFileSync(new URL(`fixtures/sveltia/${name}`, import.meta.url), 'utf8');

// Frontmatter saved by Sveltia CMS 5.29.0 in the editor (curosee-content#107). After a Sveltia
// upgrade, replace these with a fresh save if the editor's output changed.
for (const name of ['article.en.yml', 'article.ar.yml']) {
  test(`reproduces the editor's own output byte for byte (${name})`, () => {
    const saved = fixture(name);
    assert.equal(`${sveltiaYaml(load(saved))}\n`, saved);
  });
}

test('quotes only where needed, single quotes first, dates unquoted', () => {
  const out = sveltiaYaml({
    plain: 'Just words',
    colon: 'Title: subtitle',
    apostrophe: "won't: stop",
    date: '2026-12-11',
    answer: 'yes',
    'on': 'Off',
    number: '123',
    float: '1.5',
    sexagesimal: '1:30',
    bool: false,
    count: 3,
    list: ['a', 'b'],
  });
  assert.equal(
    out,
    [
      'plain: Just words',
      "colon: 'Title: subtitle'",
      `apostrophe: "won't: stop"`,
      'date: 2026-12-11',
      "answer: 'yes'",
      "'on': 'Off'",
      "number: '123'",
      "float: '1.5'",
      "sexagesimal: '1:30'",
      'bool: false',
      'count: 3',
      'list:',
      '  - a',
      '  - b',
    ].join('\n'),
  );
});

test('keeps line separators as escapes, and never wraps long lines', () => {
  const long = 'word '.repeat(60).trim();
  const out = sveltiaYaml({ sep: 'a\u2028b', long });
  assert.equal(out, `sep: "a\\Lb"\nlong: ${long}`);
  assert.deepEqual(load(out), { sep: 'a\u2028b', long });
});

test('the data and its key order survive a round trip (core schema)', () => {
  const data = { translationKey: 'k', title: "It's: a test", date: '2024-02-29', faq: [{ q: 'Q?', a: 'A: yes' }], draft: true };
  assert.equal(JSON.stringify(load(sveltiaYaml(data))), JSON.stringify(data));
});

test('stringifyFrontmatter and stringifyYamlFile write the editor layout', () => {
  const file = stringifyFrontmatter({ title: 'Hello: world', date: '2026-01-02', extra: undefined }, '\n\nBody text.\n\n');
  assert.equal(file, "---\ntitle: 'Hello: world'\ndate: 2026-01-02\n---\n\nBody text.\n");
  assert.deepEqual(parseFrontmatter(file).data, { title: 'Hello: world', date: '2026-01-02' });
  assert.equal(stringifyYamlFile({ title: 'Cards', cards: [{ id: 'one' }] }), 'title: Cards\ncards:\n  - id: one\n');
});
