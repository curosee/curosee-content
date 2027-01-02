import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { LOCALES } from './config.mjs';
import { checkPocketAids, pocketAidHash } from './pocket-aids.mjs';

const CHECK = fileURLToPath(new URL('../content-check.mjs', import.meta.url));
const SENTENCE = { en: 'Say one calm sentence', fr: 'Dites une phrase calme', es: 'Di una frase tranquila', ar: 'قولوا جملة هادئة', fa: 'یک جملهٔ آرام بگویید', pt: 'Diga uma frase calma' };

const roots = [];
after(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));

/** A valid set in every locale: locale → set object. */
function makeSet(key = 'calm-limit-setter', code = 'P1') {
  const sets = {};
  for (const locale of LOCALES) {
    const s = SENTENCE[locale];
    sets[locale] = {
      translationKey: key,
      code,
      persona: 'parent',
      icon: 'glyph-talk',
      title: s,
      description: Array(8).fill(s).join(' ').slice(0, 150).trim(),
      updated: '2026-12-10',
      sourceLocale: 'en',
      translation: { status: locale === 'en' ? 'source' : 'machine' },
      cards: Array.from({ length: 8 }, (_, i) => ({
        id: `${code.toLowerCase()}-0${i + 1}`,
        icon: 'glyph-talk',
        ageBands: ['6-9'],
        title: s,
        front: `${s}.`,
        back: `${s}.`,
      })),
    };
  }
  return sets;
}

/** Writes the sets to a temporary content folder and returns the issues content:check would report. */
async function issuesFor(mutate = () => {}, ...extra) {
  const root = mkdtempSync(path.join(tmpdir(), 'pocket-aids-'));
  roots.push(root);
  for (const sets of [makeSet(), ...extra]) {
    if (sets.en.code === 'P1') mutate(sets);
    for (const [locale, set] of Object.entries(sets)) {
      if (locale !== 'en' && set.translation.sourceHash === undefined) set.translation.sourceHash = pocketAidHash(sets.en ?? set);
      const dir = path.join(root, 'content', 'pocket-aids', set.translationKey === 'other' ? 'calm-limit-setter' : set.translationKey);
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, `index.${locale}.yml`), yaml.dump(set));
    }
  }
  const errors = [];
  const warnings = [];
  await checkPocketAids(path.join(root, 'content'), {
    error: (file, message) => errors.push(`${path.basename(file)}: ${message}`),
    warn: (file, message) => warnings.push(`${path.basename(file)}: ${message}`),
  });
  return { errors, warnings, root };
}

test('a valid set has no errors or warnings', async () => {
  const { errors, warnings } = await issuesFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings.filter((w) => !/description is/.test(w)), []);
});

test('a repository without pocket aids is fine', async () => {
  const sets = await checkPocketAids('/nonexistent', { error: assert.fail, warn: assert.fail });
  assert.equal(sets.size, 0);
});

/** @type {[string, (sets: any) => void, RegExp][]} */
const failures = [
  ['front over 120 characters', (s) => (s.en.cards[0].front = 'a'.repeat(121)), /index\.en\.yml: cards\.0\.front: .*120/],
  ['back over 120 characters', (s) => (s.fr.cards[7].back = 'a'.repeat(121)), /index\.fr\.yml: cards\.7\.back: .*120/],
  ['seven cards', (s) => s.es.cards.pop(), /index\.es\.yml: cards: /],
  ['unknown key on a card', (s) => (s.en.cards[0].note = 'x'), /cards\.0: Unrecognized key/],
  ['unknown icon', (s) => LOCALES.forEach((l) => (s[l].cards[0].icon = 'glyph-dragon')), /cards\.0\.icon/],
  ['unknown age band', (s) => LOCALES.forEach((l) => (s[l].cards[0].ageBands = ['0-2'])), /cards\.0\.ageBands\.0/],
  ['a missing locale', (s) => delete s.fa, /missing or unreadable index\.fa\.yml/],
  ['wrong folder name', (s) => (s.en.translationKey = 'other'), /must equal the folder name/],
  ['cards out of order', (s) => s.ar.cards.reverse(), /index\.ar\.yml: cards\.0\.id is "p1-08", expected "p1-01"/],
  ['code and persona disagree', (s) => LOCALES.forEach((l) => (s[l].persona = 'self')), /self sets start with S/],
  ['icon differs between locales', (s) => (s.fa.cards[2].icon = 'sticker-sun'), /index\.fa\.yml: cards\.2\.icon differs/],
  ['text left in the source language', (s) => (s.es.cards[1].back = s.en.cards[1].back), /index\.es\.yml: cards\.1\.back is not translated/],
  ['Markdown', (s) => (s.en.cards[0].back = 'Say **no** kindly.'), /cards\.0\.back: must be plain text/],
  ['HTML', (s) => (s.en.cards[0].back = 'Say <b>no</b> kindly.'), /cards\.0\.back: must be plain text/],
  ['a link', (s) => (s.en.cards[0].back = 'See https://example.com today.'), /cards\.0\.back: must not contain a link/],
  ['a line break', (s) => (s.en.cards[0].back = 'One.\nTwo.'), /cards\.0\.back: must be one line/],
  ['wording to avoid', (s) => (s.fr.cards[0].front = 'Une addiction.'), /wording to avoid/],
  ['Arabic letters in Persian', (s) => (s.fa.cards[0].front = 'يك جمله.'), /Arabic letters or digits in Persian/],
  ['Latin digits in Persian', (s) => (s.fa.cards[0].front = '10 دقیقه.'), /use Persian digits/],
  ['Latin letters in Arabic', (s) => (s.ar.cards[0].front = 'قولوا stop.'), /Latin letters in Arabic/],
  ['Latin punctuation in Arabic', (s) => (s.ar.cards[0].front = 'ماذا نفعل?'), /use Arabic punctuation/],
  ['plain space before French punctuation', (s) => (s.fr.cards[0].front = 'On choisit ensemble ?'), /non-breaking space/],
  ['straight quotes', (s) => (s.en.cards[0].front = "It's time."), /typographic quotes/],
  ['direction marks', (s) => (s.ar.cards[0].front = '‏قولوا.'), /manual direction mark/],
  ['translation without a hash', (s) => (s.fr.translation.sourceHash = null), /sourceHash/],
  ['draft without a reason', (s) => LOCALES.forEach((l) => (s[l].draft = true)), /draft: true needs a draftReason/],
];
for (const [name, mutate, expected] of failures) {
  test(`fails on: ${name}`, async () => {
    const { errors } = await issuesFor(mutate);
    assert.match(errors.join('\n'), expected);
  });
}

test('a teacher set (persona teacher, code T1, cards t1-01…) is valid', async () => {
  const teacher = makeSet('movement-breaks', 'T1');
  for (const set of Object.values(teacher)) set.persona = 'teacher';
  const { errors } = await issuesFor(undefined, teacher);
  assert.deepEqual(errors, []);
});

test('a teacher set needs a T code', async () => {
  const teacher = makeSet('movement-breaks', 'H2');
  for (const set of Object.values(teacher)) set.persona = 'teacher';
  const { errors } = await issuesFor(undefined, teacher);
  assert.match(errors.join('\n'), /code H2: teacher sets start with T/);
});

test('two sets cannot share a code', async () => {
  const { errors } = await issuesFor(undefined, makeSet('second-set', 'P1'));
  assert.match(errors.join('\n'), /set code P1 is already used/);
});

test('a translation goes stale when the source text changes', async () => {
  const stale = await issuesFor((s) => (s.fr.translation.sourceHash = pocketAidHash({ ...s.en, title: 'Old title' })));
  assert.deepEqual(stale.errors, []);
  assert.match(stale.warnings.join('\n'), /index\.fr\.yml: translation is stale/);
});

test('icons, ages and dates do not change the hash, text does', () => {
  const { en } = makeSet();
  const hash = pocketAidHash(en);
  assert.equal(pocketAidHash({ ...en, icon: 'sticker-sun', updated: '2027-01-01' }), hash);
  assert.notEqual(pocketAidHash({ ...en, description: 'New' }), hash);
});

test('content:check reports pocket-aid errors and fails', async () => {
  const { root } = await issuesFor((s) => (s.en.cards[0].front = 'a'.repeat(121)));
  const res = spawnSync(process.execPath, [CHECK], { env: { ...process.env, CONTENT_ROOT: root, GITHUB_ACTIONS: '' }, encoding: 'utf8' });
  assert.equal(res.status, 1);
  assert.match(res.stdout, /pocket-aids\/calm-limit-setter\/index\.en\.yml\n\s+✖ error\s+cards\.0\.front/);
});
