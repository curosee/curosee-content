import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { checkCollectionContent, parseEntry, sharedProjection, unknownKeys } from './lib/content-compare.mjs';
import { headersFor, parseCaddyHeaders, parseCsp, parseHeadersFile, parseNginxHeaders } from './lib/headers.mjs';
import { checkConfigPolicy, checkCsp, compareHeaderSets } from './lib/policy.mjs';
import { compareCollection, patternDisagreements } from './lib/schema-compare.mjs';

const KEY = '^[a-z0-9]+(?:-[a-z0-9]+)*$';

const schema = {
  type: 'object',
  properties: {
    translationKey: { type: 'string', pattern: KEY },
    title: { type: 'string', minLength: 1, maxLength: 200 },
    status: { type: 'string', enum: ['source', 'machine'] },
    date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    tags: { type: 'array', items: { type: 'string', pattern: KEY } },
    ages: { type: 'array', minItems: 1, items: { type: 'string', enum: ['3-5', 'adults'] } },
    faq: {
      type: 'array',
      items: { type: 'object', properties: { q: { type: 'string', minLength: 1 } }, required: ['q'], additionalProperties: false },
    },
  },
  required: ['translationKey', 'title', 'status', 'date', 'ages'],
};

const fields = () => [
  { name: 'translationKey', widget: 'string', i18n: 'sync', pattern: [KEY, 'key'] },
  { name: 'title', widget: 'string', i18n: true, maxlength: 200 },
  { name: 'status', widget: 'select', i18n: true, options: [{ value: 'source' }, { value: 'machine' }] },
  { name: 'date', widget: 'datetime', type: 'date', format: 'YYYY-MM-DD', i18n: 'sync' },
  { name: 'tags', widget: 'list', i18n: 'sync', required: false, field: { name: 'tag', widget: 'string', pattern: [KEY, 'key'] } },
  { name: 'ages', widget: 'select', i18n: 'duplicate', multiple: true, min: 1, options: ['3-5', 'adults'] },
  { name: 'faq', widget: 'list', i18n: true, required: false, fields: [{ name: 'q', widget: 'string', i18n: true }] },
  { name: 'body', widget: 'richtext', i18n: true },
];

const compare = (f) => compareCollection({ schema, fields: f, collection: 'x', hasBody: true });

test('a config that mirrors the schema has no errors', () => {
  assert.deepEqual(compare(fields()), []);
});

test('missing, unknown and differently required fields are reported', () => {
  const f = fields().filter((x) => x.name !== 'date');
  f.push({ name: 'extra', widget: 'string', i18n: true });
  f.find((x) => x.name === 'title').required = false;
  const errors = compare(f).join('\n');
  assert.match(errors, /date: in the schema but not in the CMS/);
  assert.match(errors, /extra: in the CMS config but not in the schema/);
  assert.match(errors, /title: required is false in the CMS, true in the schema/);
});

test('limits, options and list bounds must match', () => {
  const f = fields();
  f.find((x) => x.name === 'title').maxlength = 199;
  f.find((x) => x.name === 'status').options.push({ value: 'reviewed' });
  f.find((x) => x.name === 'ages').min = 2;
  const errors = compare(f).join('\n');
  assert.match(errors, /title: maxLength 200 in the schema, maxlength 199/);
  assert.match(errors, /status: options not allowed by the schema: reviewed/);
  assert.match(errors, /ages: minItems 1 in the schema, min 2/);
});

test('patterns are compared on probes, list item patterns included', () => {
  const f = fields();
  f.find((x) => x.name === 'translationKey').pattern = ['^[a-z0-9-]+$', 'loose'];
  f.find((x) => x.name === 'tags').field.pattern = undefined;
  const errors = compare(f).join('\n');
  assert.match(errors, /translationKey: CMS pattern and schema disagree on .*"abc--def"/);
  assert.match(errors, /tags\[\]: schema pattern .* has no CMS pattern/);
});

test('a CMS pattern equivalent to several schema patterns passes', () => {
  const line = ['^\\S(?:.*\\S)?$', '^[^<>*_`[\\]{}\\\\|#]*$', '^(?!.*(?:https?:|www\\.))'];
  const cms = '^(?=\\S)(?=.*\\S$)(?!.*(?:[hH][tT][tT][pP][sS]?:|[wW][wW][wW]\\.))[^<>*_`[\\]{}\\\\|#\\n]*$';
  assert.deepEqual(patternDisagreements(line, cms), []);
  assert.deepEqual(patternDisagreements(line, '^.*$').includes('**x**'), true);
});

test('a multiple select without schema enum is compared with its option source (taxonomy keys)', () => {
  const s = { type: 'object', properties: { materials: { type: 'array', items: { type: 'string', pattern: KEY } } }, required: ['materials'] };
  const f = [{ name: 'materials', widget: 'select', multiple: true, i18n: 'sync', options: ['ball', 'Paper'] }];
  const source = (p) => (p === 'materials' ? ['ball', 'books'] : undefined);
  const errors = compareCollection({ schema: s, fields: f, collection: 'x', hasBody: true, optionSource: source }).join('\n');
  assert.match(errors, /options missing in the CMS: books/);
  assert.match(errors, /options not allowed by the schema: Paper/);
  assert.match(errors, /option "Paper" does not match the schema pattern/);
  assert.match(compareCollection({ schema: s, fields: f, collection: 'x', hasBody: true }).join('\n'), /no option source/);
});

test('a list with types is compared with a schema union, one object per type', () => {
  const variant = (type, props, required) => ({
    type: 'object',
    properties: { id: { type: 'string', pattern: KEY }, type: { type: 'string', const: type }, ...props },
    required: ['id', 'type', ...required],
    additionalProperties: false,
  });
  const s = {
    type: 'object',
    properties: {
      blocks: {
        type: 'array',
        minItems: 2,
        items: { oneOf: [variant('say', { text: { type: 'string', minLength: 1, maxLength: 300 } }, ['text']), variant('draw', { size: { type: 'string', enum: ['s', 'm'] } }, ['size'])] },
      },
    },
    required: ['blocks'],
  };
  const id = { name: 'id', widget: 'string', pattern: [KEY, 'key'] };
  const f = () => [
    {
      name: 'blocks',
      widget: 'list',
      min: 2,
      types: [
        { name: 'say', widget: 'object', fields: [id, { name: 'text', widget: 'text', maxlength: 300 }] },
        { name: 'draw', widget: 'object', fields: [id, { name: 'size', widget: 'select', options: ['s', 'm'] }] },
      ],
    },
  ];
  const run = (fl) => compareCollection({ schema: s, fields: fl, collection: 'x', hasBody: false }).join('\n');
  assert.equal(run(f()), '');
  const broken = f();
  broken[0].types[0].fields[1].maxlength = 200;
  broken[0].types.pop();
  broken[0].types.push({ name: 'gap', widget: 'object', fields: [id] });
  const errors = run(broken);
  assert.match(errors, /blocks\[say\]\.text: maxLength 300 in the schema, maxlength 200/);
  assert.match(errors, /blocks\[draw\]: in the schema but not a type in the CMS/);
  assert.match(errors, /blocks\[gap\]: a CMS type the schema does not allow/);
  const notUnion = f();
  assert.match(compareCollection({ schema: { ...s, properties: { blocks: { type: 'array', minItems: 2, items: { type: 'string' } } } }, fields: notUnion, collection: 'x', hasBody: false }).join('\n'), /blocks: CMS list with types, but the schema items are not a union of objects/);
});

test('content keys unknown to the CMS are found, nested ones included', () => {
  const data = { title: 't', legacy: { wpId: 1 }, faq: [{ q: 'a', x: 1 }] };
  assert.deepEqual(unknownKeys(fields(), data), ['legacy', 'faq[0].x']);
  const typed = [{ name: 'blocks', widget: 'list', types: [{ name: 'say', widget: 'object', fields: [{ name: 'text', widget: 'text' }] }] }];
  const blocks = [{ type: 'say', text: 'a' }, { type: 'say', text: 'b', size: 'm' }, { type: 'gap', text: 'c' }];
  assert.deepEqual(unknownKeys(typed, { blocks }), ['blocks[1].size', 'blocks[2].type']);
});

test('shared projection keeps duplicate/sync values, also inside translated lists', () => {
  const f = [
    { name: 'code', i18n: 'duplicate' },
    { name: 'title', i18n: true },
    { name: 'cards', widget: 'list', i18n: true, fields: [{ name: 'id', i18n: 'duplicate' }, { name: 'front', i18n: true }] },
  ];
  const en = { code: 'P1', title: 'Hi', cards: [{ id: 'p1-01', front: 'a' }] };
  const fr = { code: 'P1', title: 'Salut', cards: [{ id: 'p1-01', front: 'b' }] };
  assert.deepEqual(sharedProjection(f, en, 'duplicate'), sharedProjection(f, fr, 'duplicate'));
  assert.notDeepEqual(sharedProjection(f, en, 'duplicate'), sharedProjection(f, { ...fr, cards: [{ id: 'p1-02' }] }, 'duplicate'));
});

test('content scan: layout, unknown keys and diverging duplicated values', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'editor-check-'));
  try {
    const dir = path.join(root, 'content/things/one');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'index.en.md'), '---\ntitle: One\nages: [adults]\ndate: 2024-01-01\n---\nBody\n');
    writeFileSync(path.join(dir, 'index.fr.md'), '---\ntitle: Un\nages: [3-5]\nsurprise: true\n---\nTexte\n');
    writeFileSync(path.join(dir, 'notes.txt'), 'x');
    writeFileSync(path.join(root, 'content/things/stray.md'), 'x');
    const collection = { name: 'things', folder: 'content/things', path: '{{slug}}/index', extension: 'md', format: 'yaml-frontmatter', fields: fields() };
    const noBody = { ...collection, fields: fields().filter((f) => f.name !== 'body') };
    const withoutBodyField = await checkCollectionContent({ root, collection: noBody, locales: ['en', 'fr'] });
    assert.match(withoutBodyField.errors.join('\n'), /index\.en\.md: has a Markdown body, but the collection has no body field/);
    const { errors, warnings, samples, entries } = await checkCollectionContent({ root, collection, locales: ['en', 'fr'] });
    assert.equal(entries, 1);
    assert.match(errors.join('\n'), /stray\.md: the CMS only reads folders/);
    assert.match(errors.join('\n'), /index\.fr\.md: key "surprise" is not defined/);
    assert.match(errors.join('\n'), /i18n: duplicate differ between languages/);
    assert.match(warnings.join('\n'), /notes\.txt/);
    assert.deepEqual(samples.date, ['2024-01-01']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a missing folder is an error, except for the classroom collection (no kits yet)', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'editor-check-'));
  try {
    const collection = { name: 'kits', folder: 'content/kits', path: '{{slug}}/index', extension: 'yml', format: 'yaml', fields: fields() };
    const open = await checkCollectionContent({ root, collection, locales: ['en', 'fr'] });
    assert.match(open.errors.join('\n'), /kits: folder content\/kits does not exist/);
    const closedOther = await checkCollectionContent({ root, collection: { ...collection, create: false }, locales: ['en', 'fr'] });
    assert.match(closedOther.errors.join('\n'), /kits: folder content\/kits does not exist/, 'create: false alone does not excuse a missing folder');
    const classroom = await checkCollectionContent({ root, collection: { ...collection, name: 'classroom', folder: 'content/classroom', create: false }, locales: ['en', 'fr'] });
    assert.deepEqual(classroom.errors, []);
    assert.match(classroom.warnings.join('\n'), /classroom: folder content\/classroom does not exist yet \(no kits\)/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('dates stay strings when parsing frontmatter', () => {
  assert.equal(parseEntry('---\ndate: 2024-01-01\n---\n', 'yaml-frontmatter').data.date, '2024-01-01');
  assert.equal(parseEntry('date: 2024-01-01\n', 'yaml').data.date, '2024-01-01');
});

const CSP =
  "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://avatars.githubusercontent.com; connect-src 'self' blob: data: https://api.github.com https://auth.example.com; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'";

test('CSP rules: no CDN, no eval, connect-src limited to GitHub (and an auth origin when one is given)', () => {
  assert.deepEqual(checkCsp(CSP, 'https://auth.example.com'), []);
  const bad = CSP.replace("script-src 'self'", "script-src 'self' https://unpkg.com 'unsafe-eval'").replace('https://api.github.com', 'https://evil.example');
  const errors = checkCsp(bad, 'https://auth.example.com').join('\n');
  assert.match(errors, /script-src must be exactly/);
  assert.match(errors, /unpkg\.com is not allowed/);
  assert.match(errors, /'unsafe-eval' is not allowed/);
  assert.match(errors, /connect-src: https:\/\/evil\.example is not allowed/);
  assert.match(checkCsp(CSP, 'https://other.example').join('\n'), /must include https:\/\/other\.example/);
});

test('config policy catches risky settings', () => {
  const config = {
    backend: { name: 'github', repo: 'curosee/curosee-content', branch: 'main', base_url: 'https://auth.example.com' },
    publish_mode: 'simple',
    media_folder: 'media',
    public_folder: '/media',
    output: { omit_empty_optional_fields: true },
    editor: { preview: false },
    i18n: { structure: 'multiple_files', locales: ['en', 'fr', 'es', 'ar', 'fa', 'pt'], default_locale: 'en' },
    field_defaults: { richtext: { captioned_images: false, linked_images: false } },
    collections: [
      {
        name: 'a',
        folder: 'content/a',
        i18n: true,
        publish: false,
        delete: false,
        fields: [{ name: 'draft', widget: 'boolean', required: false, default: true, i18n: true }, { name: 'x', widget: 'string' }],
      },
    ],
  };
  const errors = checkConfigPolicy(config, CSP).join('\n');
  assert.match(errors, /publish_mode must be editorial_workflow/);
  assert.match(errors, /backend\.base_url must be https:\/\/editor\.curosee\.com/);
  assert.match(errors, /backend\.auth_endpoint must be oauth\/authorize/);
  assert.match(errors, /a: draft: no default on optional fields/);
  assert.match(errors, /a: x: set i18n/);
});

test('header files are parsed and compared', () => {
  const rules = parseHeadersFile('/*\n  X-Robots-Tag: noindex\n  Referrer-Policy: same-origin\n/assets/*\n  Cache-Control: immutable\n');
  assert.deepEqual(headersFor(rules, '/assets/a.js'), { 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'same-origin', 'Cache-Control': 'immutable' });
  assert.deepEqual(parseCaddyHeaders('\theader {\n\t\tX-Robots-Tag "noindex"\n\t\t-Server\n\t}\n'), { 'X-Robots-Tag': 'noindex' });
  assert.deepEqual(parseNginxHeaders('    add_header X-Robots-Tag "noindex" always;\n    add_header Cache-Control $c always;\n'), { 'X-Robots-Tag': 'noindex' });
  const errors = compareHeaderSets({ a: { 'X-Robots-Tag': 'noindex' }, b: { 'X-Robots-Tag': 'none' } }).join('\n');
  assert.match(errors, /X-Robots-Tag: a has "noindex", b has "none"/);
  assert.deepEqual(parseCsp("default-src 'none'; img-src 'self' blob:")['img-src'], ["'self'", 'blob:']);
});
