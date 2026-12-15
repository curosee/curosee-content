// Runs content:check against small fixture repositories (CONTENT_ROOT override).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter } from './lib/frontmatter.mjs';
import { textFingerprint } from './lib/hash.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'content-check.mjs');
const LOCALES = ['en', 'fr', 'es', 'ar', 'fa', 'pt'];

const CATEGORIES = `screen-exposure:\n  labels: { en: Screens, fr: Écrans, es: Pantallas, ar: الشاشات, fa: صفحه‌نمایش, pt: Telas }\n`;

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

const PLAN_HEAD = 'n,topic,slug,title,format,status,sensitive,wave,languages,main_query,leads_to,owner,review_by,origin';
const PLAN = 'docs/editorial/plan.csv';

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
  mkdirSync(path.join(root, 'docs', 'editorial', 'reviews'), { recursive: true });
  writeFileSync(path.join(root, PLAN), `${PLAN_HEAD}\n1,Topic,sample,Sample,kit,published,,1,all,sample question,,,,existing\n`);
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

test('reference-style images are resolved through their definitions (first definition wins)', () => {
  const body = [
    'External ![a][ext] and missing ![b][Missing   File] and duplicate ![c][dup].',
    '',
    '[ext]: https://example.com/a.jpg',
    '[missing file]: /media/articles/sample/nope.webp',
    '[dup]: /media/articles/sample/first.webp',
    '[DUP]: /media/articles/sample/second.webp',
  ].join('\n');
  const { code, out } = run(fixture((root) => write(root, 'content/articles/sample/index.en.md', article('en', {}, body))));
  assert.equal(code, 1);
  assert.match(out, /external image https:\/\/example\.com\/a\.jpg/);
  assert.match(out, /image \/media\/articles\/sample\/nope\.webp does not exist in media/);
  assert.match(out, /image \/media\/articles\/sample\/first\.webp does not exist in media/);
  assert.doesNotMatch(out, /second\.webp does not exist/);
});

test('reference-style images with unsafe or non-media URLs fail, even in drafts', () => {
  const body = '![x][svg]\n\n[svg]: /media/articles/sample/evil.svg';
  const { code, out } = run(
    fixture((root) => write(root, 'content/articles/sample/index.fr.md', article('fr', { draft: 'true', draftReason: 'wip' }, body))),
  );
  assert.equal(code, 1);
  assert.match(out, /image \/media\/articles\/sample\/evil\.svg.*must be a \/media\/\.\.\. path/);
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

// ---------------------------------------------------------------------------------------------
// Security rules (the app renders this content; anyone can open a PR).

const authorWith = (fm, body = 'Bio.') =>
  `---\ntranslationKey: team\nname: Team\nsourceLocale: en\ntranslation: { status: source }\n${fm}---\n\n${body}\n`;

test('URL fields must be https', () => {
  const { code, out } = run(
    fixture((root) => {
      write(root, 'content/authors/team/index.en.md', authorWith('sameAs: ["javascript:alert(1)", "http://example.org/me"]\n'));
      write(root, 'content/articles/sample/index.fr.md', article('fr', { legacy: '{ wpUrl: "data:text/html,x" }' }));
    }),
  );
  assert.equal(code, 1);
  assert.match(out, /frontmatter sameAs\.0: must be an https:\/\/ URL/);
  assert.match(out, /frontmatter sameAs\.1: must be an https:\/\/ URL/);
  assert.match(out, /frontmatter legacy\.wpUrl: must be an https:\/\/ URL/);
  const ok = run(fixture((root) => write(root, 'content/authors/team/index.en.md', authorWith('sameAs: ["https://example.org/me"]\n'))));
  assert.equal(ok.code, 0, ok.out);
});

test('SVG and path traversal in image fields fail', () => {
  const { code, out } = run(
    fixture((root) => {
      write(root, 'content/articles/sample/index.en.md', article('en', { image: '/media/articles/sample/a.svg', imageAlt: 'x' }));
      write(root, 'content/articles/sample/index.fr.md', article('fr', { image: '/media/../../etc/passwd.png', imageAlt: 'x' }));
      write(root, 'content/articles/sample/index.es.md', article('es', { aliases: '["//evil.example"]' }));
    }),
  );
  assert.equal(code, 1);
  assert.match(out, /index\.en\.md\n(?:.*\n)*?.*frontmatter image: must be a \/media\/\.\.\. path/);
  assert.match(out, /index\.fr\.md\n(?:.*\n)*?.*frontmatter image: must be a \/media\/\.\.\. path/);
  assert.match(out, /frontmatter aliases\.0: must be a site path/);
});

test('unsafe link and image schemes fail, even in drafts', () => {
  const body = [
    '[a](javascript:alert(1)) [b](<java\tscript:alert(1)>) [c](JaVaScRiPt&#58;alert(1)) [d](http://example.org)',
    '[e](//evil.example/x) [f](data:text/html,x) <vbscript:msgbox>',
    '![g](data:image/png;base64,AAAA) ![h](/media/articles/sample/x.svg)',
    '',
    '[ref]: javascript:alert(2)',
  ].join('\n');
  const { code, out } = run(
    fixture((root) => write(root, 'content/articles/sample/index.fr.md', article('fr', { draft: 'true', draftReason: 'wip' }, body))),
  );
  assert.equal(code, 1);
  assert.equal((out.match(/link javascript:alert\(1\).*disallowed scheme javascript:/gi) ?? []).length, 2, out); // a, c (entity decoded)
  assert.match(out, /link java\tscript:alert\(1\).*disallowed scheme javascript:/);
  assert.match(out, /link http:\/\/example\.org.*disallowed scheme http: \(use https:\/\/\)/);
  assert.match(out, /link \/\/evil\.example\/x.*protocol-relative/);
  assert.match(out, /link data:text\/html,x.*disallowed scheme data:/);
  assert.match(out, /link vbscript:msgbox.*disallowed scheme vbscript:/);
  assert.match(out, /image data:image\/png.*disallowed scheme data:/);
  assert.match(out, /image \/media\/articles\/sample\/x\.svg.*no SVG/);
  assert.match(out, /link javascript:alert\(2\).*disallowed scheme/);
});

test('https, mailto, tel, anchors and site paths are allowed', () => {
  const body = '[a](https://example.org) [b](mailto:hi@example.org) [c](tel:+33123456789) [d](#top) [e](/courses/x) [f](/articles/sample)';
  const { code, out } = run(fixture((root) => write(root, 'content/articles/sample/index.fr.md', article('fr', {}, body))));
  assert.equal(code, 0, out);
});

// Bare URLs GFM's autolink literal breaks: [Markdown, the URL as GFM reads it, the swallowed character].
// Rows marked "transform" have no position in mdast (www. after a mark, a URL after an unbalanced [).
const BROKEN_BARE_URLS = [
  ['منبع: https://example.org/a؛ متن', 'https://example.org/a؛', '؛'],
  ['Voir https://example.org/b، ici', 'https://example.org/b،', '،'],
  ['آیا https://example.org/q؟ بله', 'https://example.org/q؟', '؟'],
  ['Source : «https://example.org/c» texte', 'https://example.org/c»', '»'],
  ['(https://example.org/d)، و', 'https://example.org/d)،', '،'],
  ['https://example.org/eمتن', 'https://example.org/eمتن', 'م'],
  ['https://example.org/f‌ متن', 'https://example.org/f‌', '‌'],
  ['«www.example.org/g» texte', 'www.example.org/g»', '»'], // transform
  ['« www.example.org/h » texte', 'www.example.org/h »', ' '], // transform
  ['منبع:www.example.org/i؛ متن', 'www.example.org/i؛', '؛'], // transform
  ['متن،www.example.org/j، متن', 'www.example.org/j،', '،'], // transform
  ['“www.example.org/k”، x', 'www.example.org/k”،', '”'], // transform
  ['[sic https://example.org/l؛ متن', 'https://example.org/l؛', '؛'], // transform
  ['(https://example.org/m)و متن', 'https://example.org/m)و', 'و'],
  ['https://example.org/n.متن', 'https://example.org/n.متن', 'م'],
  ['https://example.org/o"متن', 'https://example.org/o"متن', 'م'],
  ['«https://www.youm7.com/story/حجب-«روبلوكس»/7545223» x', 'https://www.youm7.com/story/حجب-«روبلوكس»/7545223»', '»'],
  ['See https://example.org/p—or call us', 'https://example.org/p—or', '—'],
  ['Visit www.commonsensemedia.org’s guide', 'www.commonsensemedia.org’s', '’'], // transform
  ['Read https://example.org/guide’s intro', 'https://example.org/guide’s', '’'],
  ['Voir «https://example.org/r»,texte', 'https://example.org/r»,texte', '»'],
  ['https://example.org/s…and more', 'https://example.org/s…and', '…'],
  ['https://example.org/t،2024 x', 'https://example.org/t،2024', '،'],
  ['«<www.example.org/u>» texte', 'www.example.org/u>»', '»'], // transform
  ['(https://fa.wikipedia.org/wiki/تهران)و متن', 'https://fa.wikipedia.org/wiki/تهران)و', 'و'],
  ['https://fa.wikipedia.org/wiki/تهران"و متن', 'https://fa.wikipedia.org/wiki/تهران"و', 'و'],
  ['https://fa.wikipedia.org/wiki/تهران,و', 'https://fa.wikipedia.org/wiki/تهران,و', 'و'],
  ['https://fa.wikipedia.org/wiki/تهران.و متن', 'https://fa.wikipedia.org/wiki/تهران.و', 'و'],
];

const reEscape = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

test('non-ASCII punctuation or letters glued to the end of a bare URL fail, even in drafts (GFM puts them in the href)', () => {
  const body = BROKEN_BARE_URLS.map(([md]) => md).join('\n\n');
  const published = run(fixture((root) => write(root, 'content/articles/sample/index.fr.md', article('fr', {}, body))));
  assert.equal(published.code, 1, published.out);
  for (const [md, url, char] of BROKEN_BARE_URLS) {
    assert.match(published.out, new RegExp(`error +bare URL ${reEscape(url)} \\(body line \\d+\\) swallows "${reEscape(char)}"`), `${md}\n${published.out}`);
  }
  assert.equal(published.out.match(/bare URL/g)?.length, BROKEN_BARE_URLS.length, published.out);
  assert.match(published.out, /swallows "»" \(U\+00BB\) into the link: write <url>/);
  assert.match(published.out, /swallows "؛" \(U\+061B\) into the link: add a space before it, or write <url>/);
  assert.match(published.out, /bare URL www\.example\.org\/u>» \(body line \d+\) swallows "»" \(U\+00BB\) into the link: add https:\/\/ and write <https:\/\/…>/);

  const draft = run(fixture((root) => write(root, 'content/articles/sample/index.fr.md', article('fr', { draft: 'true', draftReason: 'wip' }, 'Voir https://example.org/a؛ ici'))));
  assert.equal(draft.code, 1, draft.out);
  assert.match(draft.out, /error +bare URL https:\/\/example\.org\/a؛/);
});

// Must pass: ASCII punctuation GFM trims, [text](url), <url>, code, and non-ASCII characters inside a path.
const FINE_BARE_URLS = [
  'See https://example.org/a. Then https://example.org/b, https://example.org/c; (https://example.org/d) and https://example.org/e ؛ text.',
  '[x](https://example.org/f)؛ و <https://example.org/g>، و `https://example.org/h؛` و',
  'https://fa.wikipedia.org/wiki/ویکی‌پدیا',
  'https://fa.wikipedia.org/wiki/بازی‌های_ویدئویی متن',
  'https://en.wikipedia.org/wiki/Dunning–Kruger_effect text',
  'https://fr.wikipedia.org/wiki/L’Express texte',
  'https://example.com/a·b text',
  'https://www.youm7.com/story/حجب-«روبلوكس»/7545223 x',
  'https://fr.wikipedia.org/wiki/Télévision et https://www.example.com/روبلوكس-تعود/ ok',
  'https://ar.wikipedia.org/wiki/تصنيف:ألعاب x',
  'https://fa.wikipedia.org/wiki/ویکی‌پدیا:قهوه‌خانه x',
  'https://example.org/1۲۳ x',
];

test('bare URLs that GFM links correctly pass, and FAQ text (plain text in the app) is not checked', () => {
  const body = FINE_BARE_URLS.join('\n\n');
  const fine = run(fixture((root) => write(root, 'content/articles/sample/index.fr.md', article('fr', {}, body))));
  assert.equal(fine.code, 0, fine.out);
  assert.doesNotMatch(fine.out, /bare URL/);

  const faq = run(fixture((root) => write(root, 'content/articles/sample/index.fr.md', article('fr', { faq: '[{ q: "Où ?", a: "Voir https://example.org/a؟" }]' }))));
  assert.equal(faq.code, 0, faq.out);
  assert.doesNotMatch(faq.out, /bare URL/);
});

test('raw HTML fails in published files; script-capable HTML fails even in drafts', () => {
  const published = run(fixture((root) => write(root, 'content/articles/sample/index.fr.md', article('fr', {}, 'H<sub>2</sub>O and E = mc<sup>2</sup><br>'))));
  assert.equal(published.code, 1);
  assert.match(published.out, /error +raw HTML in Markdown \(body line \d+\): <sub>/);
  assert.match(published.out, /error +raw HTML in Markdown \(body line \d+\): <br>/);

  const draft = run(
    fixture((root) =>
      write(
        root,
        'content/articles/sample/index.fr.md',
        article('fr', { draft: 'true', draftReason: 'wip' }, '<img src=x onerror=alert(1)>\n\nText <a href="javascript:alert(1)">x</a> and <b>bold</b>.'),
      ),
    ),
  );
  assert.equal(draft.code, 1, draft.out);
  assert.match(draft.out, /error +dangerous raw HTML \(event handler attribute\)/);
  assert.match(draft.out, /error +dangerous raw HTML \(script URL\)/);
  assert.match(draft.out, /warning raw HTML in Markdown \(body line \d+\): <b>/);
});

test('author bodies and FAQ answers get the body checks', () => {
  const { code, out } = run(
    fixture((root) => {
      write(root, 'content/authors/team/index.en.md', authorWith('', 'Bio with [x](javascript:alert(1)) and <iframe src="https://e.example"></iframe> REF [^1^]'));
      write(root, 'content/articles/sample/index.fr.md', article('fr', { faq: '[{ q: "Why?", a: "See [x](data:text/html,1)" }]' }));
    }),
  );
  assert.equal(code, 1);
  assert.match(out, /authors\/team\/index\.en\.md\n(?:.*\n)*?.*link javascript:alert\(1\)/);
  assert.match(out, /dangerous raw HTML \(active element\)/);
  assert.match(out, /REF \[\^n\^\] citation placeholder/);
  assert.match(out, /link data:text\/html,1 in faq\.0\.a: disallowed scheme data:/);
});

test('SVG files under media/ fail, also when renamed to a raster extension', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>';
  const { code, out } = run(
    fixture((root) => {
      mkdirSync(path.join(root, 'media/articles/sample'), { recursive: true });
      write(root, 'media/articles/sample/logo.svg', svg);
      write(root, 'media/articles/sample/fake.png', svg);
    }),
  );
  assert.equal(code, 1);
  assert.match(out, /SVG is not allowed in media\//);
  assert.match(out, /fake\.png\n.*file content is svg, not a raster image/);
});

test('redirect targets must stay on curosee.com', () => {
  const redirects = (to) =>
    JSON.stringify({ redirects: [{ scope: 'cms-host', from: '/old/', to, status: 301, source: 'wp-page' }] });
  const bad = run(fixture((root) => write(root, 'content/redirects.generated.json', redirects('https://evil.example/'))));
  assert.equal(bad.code, 1);
  assert.match(bad.out, /redirects\.0\.to/);
  const ok = run(fixture((root) => write(root, 'content/redirects.generated.json', redirects('https://curosee.com/en/articles/sample'))));
  assert.equal(ok.code, 0, ok.out);
});

// ---------------------------------------------------------------------------------------------
// Editorial plan (the rules themselves are tested in scripts/lib/editorial.test.mjs).

test('the editorial plan is checked against the articles and their review records', () => {
  const unlisted = run(fixture((root) => write(root, PLAN, `${PLAN_HEAD}\n`)));
  assert.equal(unlisted.code, 1);
  assert.match(unlisted.out, /published but not listed in docs\/editorial\/plan\.csv/);

  const newRow = `${PLAN_HEAD}\n1,Topic,sample,Sample,kit,published,,2,en,sample question,,,,new\n`;
  const unreviewed = run(fixture((root) => write(root, PLAN, newRow)));
  assert.equal(unreviewed.code, 1);
  assert.match(unreviewed.out, /no review record docs\/editorial\/reviews\/sample\.md/);

  const text = (l, body = 'Text.[^1] [Print it](/printables/screen-free-week)\n\n[^1]: Doe (2020). https://doi.org/10.1/x') => article(l, {}, body);
  const reviewedRepo = (sourceText) =>
    fixture((root) => {
      write(root, PLAN, newRow);
      const stamp = (l) => {
        const { data, body } = parseFrontmatter(text(l));
        return textFingerprint(data, body);
      };
      const rows = [`| Writer | | | w | d |`];
      for (const c of ['Sources', 'Quality and safety', 'Advisor']) rows.push(`| ${c} | pass | ${stamp('en')} | ${c} | d |`);
      for (const l of LOCALES.slice(1)) rows.push(`| Translator ${l} | | | t | d |`, `| Language ${l} | pass | ${stamp(l)} | c | d |`);
      write(root, 'docs/editorial/reviews/sample.md', `## Verdicts\n\n${rows.join('\n')}\n`);
      for (const l of LOCALES) write(root, `content/articles/sample/index.${l}.md`, text(l));
      if (sourceText) write(root, 'content/articles/sample/index.en.md', text('en', sourceText));
    });
  const reviewed = run(reviewedRepo());
  assert.equal(reviewed.code, 0, reviewed.out);
  const changed = run(reviewedRepo('Changed.[^1] [Print it](/printables/screen-free-week)\n\n[^1]: Doe (2020). https://doi.org/10.1/x'));
  assert.equal(changed.code, 1);
  assert.match(changed.out, /"Sources" is not for this version of the text/);
});

test('a missing or unreadable editorial plan fails', () => {
  const missing = run(fixture((root) => rmSync(path.join(root, PLAN))));
  assert.equal(missing.code, 1);
  assert.match(missing.out, /docs\/editorial\/plan\.csv\n.*missing file/);
  const broken = run(fixture((root) => write(root, PLAN, `${PLAN_HEAD}\n1,Phones, rules,sample\n`)));
  assert.equal(broken.code, 1);
  assert.match(broken.out, /line 2 has 4 fields/);
});

test('printables and print pages are known routes', () => {
  const body = '[a](/printables) [b](/printables/screen-free-week) [c](/print/sticker-chart-14) [d](/printables/activities/x) [e](/nowhere) [f](/print/bingo)';
  const { out } = run(fixture((root) => write(root, 'content/articles/sample/index.fr.md', article('fr', {}, body))));
  assert.deepEqual(out.match(/unknown app route \S+/g), ['unknown app route /nowhere', 'unknown app route /print/bingo']);
});

test('the teachers’ page and the kit pages are known routes', () => {
  const body = '[a](/classroom) [b](/classroom/my-sleep) [c](/classroom/my-sleep/family) [d](/classrooms)';
  const { out } = run(fixture((root) => write(root, 'content/articles/sample/index.fr.md', article('fr', {}, body))));
  assert.deepEqual(out.match(/unknown app route \S+/g), ['unknown app route /classrooms']);
});
