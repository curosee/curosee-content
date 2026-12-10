// Runs content:check against small fixture repositories (CONTENT_ROOT override).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'content-check.mjs');
const LOCALES = ['en', 'fr', 'es', 'ar', 'fa'];

const CATEGORIES = `screen-exposure:\n  labels: { en: Screens, fr: Écrans, es: Pantallas, ar: الشاشات, fa: صفحه‌نمایش }\n`;

function article(locale, extra = {}, body = 'Body text with a source.[^1]\n\n[^1]: Doe (2020). https://doi.org/10.1/x') {
  const fm = {
    translationKey: 'sample',
    title: `Title ${locale}`,
    description: 'A standalone summary of the article that is long enough to pass the description length warning check.',
    date: '2024-01-01',
    author: 'team',
    category: 'screen-exposure',
    sourceLocale: 'en',
    translation: locale === 'en' ? '{ status: source }' : '{ status: machine }',
    ...extra,
  };
  const yaml = Object.entries(fm)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
  return `---\n${yaml}\n---\n\n${body}\n`;
}

function author(locale) {
  return `---\ntranslationKey: team\nname: Team ${locale}\nsourceLocale: en\ntranslation: ${locale === 'en' ? '{ status: source }' : '{ status: machine }'}\n---\n\nBio.\n`;
}

/** @param {(root: string) => void} [mutate] */
function fixture(mutate) {
  const root = mkdtempSync(path.join(tmpdir(), 'content-check-'));
  mkdirSync(path.join(root, 'content', 'taxonomies'), { recursive: true });
  mkdirSync(path.join(root, 'media'), { recursive: true });
  writeFileSync(path.join(root, 'content', 'taxonomies', 'categories.yml'), CATEGORIES);
  for (const l of LOCALES) {
    mkdirSync(path.join(root, 'content', 'articles', 'sample'), { recursive: true });
    mkdirSync(path.join(root, 'content', 'authors', 'team'), { recursive: true });
    writeFileSync(path.join(root, 'content', 'articles', 'sample', `index.${l}.md`), article(l));
    writeFileSync(path.join(root, 'content', 'authors', 'team', `index.${l}.md`), author(l));
  }
  mutate?.(root);
  return root;
}

function run(root) {
  const res = spawnSync(process.execPath, [SCRIPT], { env: { ...process.env, CONTENT_ROOT: root, GITHUB_ACTIONS: '' }, encoding: 'utf8' });
  rmSync(root, { recursive: true, force: true });
  return { code: res.status, out: `${res.stdout}${res.stderr}` };
}

const write = (root, rel, text) => writeFileSync(path.join(root, rel), text);

test('a valid repository passes', () => {
  const { code, out } = run(fixture());
  assert.equal(code, 0, out);
  assert.match(out, /0 error\(s\)/);
});

test('ChatGPT links and REF placeholders fail in published files', () => {
  const { code, out } = run(
    fixture((root) => write(root, 'content/articles/sample/index.fr.md', article('fr', {}, 'See REF [^1^] and [chat](https://chat.openai.com/c/123).'))),
  );
  assert.equal(code, 1);
  assert.match(out, /link to a ChatGPT conversation/);
  assert.match(out, /REF \[\^n\^\] citation placeholder/);
});

test('the same residue in a draft is only a warning', () => {
  const { code, out } = run(
    fixture((root) =>
      write(root, 'content/articles/sample/index.fr.md', article('fr', { draft: 'true', draftReason: 'needs review' }, 'See REF [^1^] here.')),
    ),
  );
  assert.equal(code, 0, out);
  assert.match(out, /warning.*REF/);
});

test('draft without draftReason, wrong translationKey and unknown keys fail', () => {
  const { code, out } = run(
    fixture((root) => write(root, 'content/articles/sample/index.es.md', article('es', { draft: 'true', translationKey: 'other', foo: 'bar' }))),
  );
  assert.equal(code, 1);
  assert.match(out, /draft: true needs a draftReason/);
  assert.match(out, /translationKey "other" must equal the folder name/);
  assert.match(out, /Unrecognized key/i);
});

test('a missing locale fails unless listed in missing-locales.yml', () => {
  const missing = run(fixture((root) => rmSync(path.join(root, 'content/articles/sample/index.fa.md'))));
  assert.equal(missing.code, 1);
  assert.match(missing.out, /missing locale fa/);
  const listed = run(
    fixture((root) => {
      rmSync(path.join(root, 'content/articles/sample/index.fa.md'));
      write(root, 'content/missing-locales.yml', 'articles:\n  sample:\n    locales: [fa]\n    reason: not translated yet\n');
    }),
  );
  assert.equal(listed.code, 0, listed.out);
});

test('missing images, external images, broken internal links and unmatched footnotes fail', () => {
  const body = '![x](/media/articles/sample/nope.webp)\n\n![y](https://example.com/a.jpg)\n\n[old](/articles/does-not-exist) text[^9]';
  const { code, out } = run(fixture((root) => write(root, 'content/articles/sample/index.en.md', article('en', {}, body))));
  assert.equal(code, 1);
  assert.match(out, /does not exist in media/);
  assert.match(out, /external image/);
  assert.match(out, /broken internal link \/articles\/does-not-exist/);
  assert.match(out, /footnote \[\^9\] has no definition/);
});

test('media over the 1 MB budget fails', () => {
  const { code, out } = run(
    fixture((root) => {
      mkdirSync(path.join(root, 'media/articles/sample'), { recursive: true });
      write(root, 'media/articles/sample/big.webp', Buffer.alloc(1024 * 1024 + 10).toString());
    }),
  );
  assert.equal(code, 1);
  assert.match(out, /exceeds the 1 MB media budget/);
});
