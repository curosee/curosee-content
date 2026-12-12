import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autolinkSwallowedChar } from './lint.mjs';

// [bare URL as GFM reads it, swallowed character, fix]
const BROKEN = [
  ['https://example.org/a؛', '؛', 'space'],
  ['https://example.org/a)،', '،', 'space'],
  ['https://example.org/a»', '»', 'angle'],
  ['www.example.org/a »', ' ', 'angle'],
  ['www.example.org/a”،', '”', 'angle'],
  ['https://example.org/a‌', '‌', 'space'],
  ['https://example.org/a…', '…', 'space'],
  ['https://example.org/aمتن', 'م', 'space'],
  ['https://example.org/c)و', 'و', 'space'],
  ['https://example.org/a.متن', 'م', 'space'],
  ['https://example.org/a"متن', 'م', 'space'],
  ['https://example.org/a؛متن', '؛', 'space'],
  ['https://www.youm7.com/story/حجب-«روبلوكس»/7545223»', '»', 'angle'],
];
for (const [url, char, fix] of BROKEN) {
  test(`autolinkSwallowedChar flags ${JSON.stringify(url)}`, () => assert.deepEqual(autolinkSwallowedChar(url), { char, fix }));
}

const FINE = [
  'https://example.org/a',
  'https://example.org/a)',
  'https://fa.wikipedia.org/wiki/صفحه',
  'https://fa.wikipedia.org/wiki/ویکی‌پدیا',
  'https://fa.wikipedia.org/wiki/بازی‌های_ویدئویی',
  'https://en.wikipedia.org/wiki/Dunning–Kruger_effect',
  'https://fr.wikipedia.org/wiki/L’Express',
  'https://fr.wikipedia.org/wiki/Télévision',
  'https://example.com/a·b',
  'https://www.youm7.com/story/حجب-«روبلوكس»/7545223',
  'https://www.ennaharonline.com/روبلوكس-تعود-إلى-الجزائر-وهذه-أبرز-ال/',
  'https://ar.wikipedia.org/wiki/COVID-19_جائحة',
];
for (const url of FINE) {
  test(`autolinkSwallowedChar passes ${JSON.stringify(url)}`, () => assert.equal(autolinkSwallowedChar(url), null));
}
