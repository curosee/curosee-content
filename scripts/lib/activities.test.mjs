import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { CONTENT_DIR, LOCALES } from './config.mjs';
import {
  activityHash,
  buildActivitiesData,
  checkBalance,
  lintLocaleText,
  loadActivities,
  loadMaterials,
  serializeActivitiesData,
  validateActivities,
} from './activities.mjs';
import { CATALOG_MINIMUMS, activitiesDataSchema, activitySchema } from './activities-schema.mjs';

const MATERIALS = {
  paper: { labels: { en: 'paper', fr: 'papier', es: 'papel', ar: 'ورق', fa: 'کاغذ', pt: 'papel' }, under3: false },
  scarf: { labels: { en: 'scarf', fr: 'foulard', es: 'pañuelo', ar: 'وشاح', fa: 'روسری', pt: 'lenço' }, under3: true },
  scissors: { labels: { en: 'scissors', fr: 'ciseaux', es: 'tijeras', ar: 'مقص', fa: 'قیچی', pt: 'tesoura' }, under3: false, sharp: true },
  fruit: { labels: { en: 'fruit', fr: 'fruits', es: 'fruta', ar: 'فاكهة', fa: 'میوه', pt: 'frutas' }, under3: false, food: true },
};

const TEXT = {
  en: { title: 'Paper game', summary: 'A calm game with paper that the whole family can play together.', steps: ['Fold it.', 'Pass it on.', 'Laugh together.'], offlineNudge: 'Phones in the basket.' },
  fr: { title: 'Jeu de papier', summary: 'Un jeu calme avec du papier pour toute la famille ensemble.', steps: ['Pliez.', 'Passez.', 'Riez ensemble.'], offlineNudge: 'Les téléphones au panier.' },
  es: { title: 'Juego de papel', summary: 'Un juego tranquilo con papel para toda la familia junta.', steps: ['Dobla.', 'Pasa.', 'Rían juntos.'], offlineNudge: 'Los teléfonos a la cesta.' },
  ar: { title: 'لعبة الورق', summary: 'لعبة هادئة بالورق تلعبها العائلة كلها معًا في البيت.', steps: ['اطووا.', 'مرّروا.', 'اضحكوا معًا.'], offlineNudge: 'الهواتف في السلة.' },
  fa: { title: 'بازی کاغذی', summary: 'یک بازی آرام با کاغذ که همهٔ خانواده با هم بازی می‌کنند.', steps: ['تا کنید.', 'رد کنید.', 'با هم بخندید.'], offlineNudge: 'گوشی‌ها در سبد.' },
  pt: { title: 'Jogo de papel', summary: 'Um jogo calmo com papel para toda a família jogar junto.', steps: ['Dobre.', 'Passe adiante.', 'Riam juntos.'], offlineNudge: 'Os celulares na cesta.' },
};

const SHARED = {
  ageBands: ['6-8'],
  durationMin: 10,
  durationMax: 20,
  setting: 'indoor',
  season: ['any'],
  occasions: ['rainy-day'],
  energy: 'calm',
  who: ['family'],
  prep: 'none',
  supervision: 'nearby',
  skills: ['creativity'],
  materials: ['paper'],
  glyph: 'paint',
  sourceLocale: 'en',
};

/** In-memory activity: id → locale → entry, with optional overrides per locale or for all. */
function activity(id, { shared = {}, text = {}, locales = LOCALES, staleHash = false } = {}) {
  const hash = activityHash({ ...TEXT.en, ...(text.en ?? {}), ...(text.all ?? {}) });
  const byLocale = new Map();
  for (const l of locales) {
    const data = {
      id,
      ...TEXT[l],
      ...(text.all ?? {}),
      ...(text[l] ?? {}),
      ...SHARED,
      ...shared,
      translation: l === 'en' ? { status: 'source' } : { status: 'machine', sourceHash: staleHash ? '0000000000000000' : hash },
    };
    byLocale.set(l, { id, locale: l, file: `content/activities/${id}/index.${l}.md`, data, body: '', valid: activitySchema.safeParse(data).success });
  }
  return [id, byLocale];
}

const run = (entries, materials = MATERIALS) =>
  validateActivities({ entries: new Map(entries), materials, materialsFile: 'materials.yml', activitiesDir: 'content/activities', minimums: null });
const errors = (issues) => issues.filter((i) => i.level === 'error').map((i) => i.message);
const warnings = (issues) => issues.filter((i) => i.level === 'warning').map((i) => i.message);

test('a valid activity in every locale passes the schema and the rules', () => {
  const entry = activity('paper-game');
  for (const e of entry[1].values()) assert.equal(e.valid, true, `${e.locale}: ${JSON.stringify(activitySchema.safeParse(e.data).error?.issues)}`);
  assert.deepEqual(errors(run([entry])), []);
});

test('schema: steps 3-6, unknown keys, "any" season alone, durationMax >= durationMin', () => {
  const base = { id: 'x', ...TEXT.en, ...SHARED, translation: { status: 'source' } };
  assert.equal(activitySchema.safeParse(base).success, true);
  assert.equal(activitySchema.safeParse({ ...base, steps: ['a', 'b'] }).success, false);
  assert.equal(activitySchema.safeParse({ ...base, steps: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }).success, false);
  assert.equal(activitySchema.safeParse({ ...base, extra: 1 }).success, false);
  assert.equal(activitySchema.safeParse({ ...base, season: ['any', 'winter'] }).success, false);
  assert.equal(activitySchema.safeParse({ ...base, durationMin: 30, durationMax: 10 }).success, false);
  assert.equal(activitySchema.safeParse({ ...base, ageBands: ['0-3'] }).success, false);
  assert.equal(activitySchema.safeParse({ ...base, summary: 'See https://example.com for more ideas to try at home' }).success, false);
  assert.equal(activitySchema.safeParse({ ...base, glyph: 'unknown-glyph' }).success, false);
});

test('missing locales and shared-field drift are errors', () => {
  assert.match(errors(run([activity('a', { locales: ['en', 'fr', 'es', 'ar'] })])).join('\n'), /missing locale fa/);
  const drift = activity('b');
  drift[1].get('fr').data.durationMin = 15;
  assert.match(errors(run([drift])).join('\n'), /durationMin differs from the source locale/);
});

test('stale or missing sourceHash', () => {
  assert.match(warnings(run([activity('a', { staleHash: true })])).join('\n'), /translation is stale/);
  const noHash = activity('b');
  delete noHash[1].get('es').data.translation.sourceHash;
  assert.match(errors(run([noHash])).join('\n'), /sourceHash is required/);
});

test('screens may only be mentioned in offlineNudge', () => {
  assert.deepEqual(errors(run([activity('a')])), []);
  const en = run([activity('b', { text: { en: { steps: ['Open the app.', 'Fold it.', 'Pass it on.'] } } })]);
  assert.match(errors(en).join('\n'), /mentions a screen \("app"\)/);
  const fr = run([activity('c', { text: { fr: { summary: 'Un jeu à faire sans écran, avec du papier, pour toute la famille.' } } })]);
  assert.match(errors(fr).join('\n'), /mentions a screen \("écran"\)/);
  const fa = run([activity('d', { text: { fa: { steps: ['گوشی را بردارید.', 'رد کنید.', 'بخندید.'] } } })]);
  assert.match(errors(fa).join('\n'), /mentions a screen \("گوشی"\)/);
});

test('alcohol and pork words fail in every locale, without false positives inside other words', () => {
  assert.match(errors(run([activity('a', { text: { es: { steps: ['Corta el jamón.', 'Pasa.', 'Rían.'] } } })])).join('\n'), /"jamón"/);
  assert.match(errors(run([activity('b', { text: { ar: { steps: ['اشربوا البيرة.', 'مرّروا.', 'اضحكوا.'] } } })])).join('\n'), /"بيرة"/);
  // "كبيرة" (big) contains the letters of "بيرة" but is not the word; "hamster" is not "ham".
  assert.deepEqual(errors(run([activity('c', { text: { ar: { steps: ['خذوا ورقة كبيرة.', 'مرّروا.', 'اضحكوا.'] }, en: {} } })])), []);
  assert.deepEqual(errors(run([activity('d', { text: { all: {}, en: { title: 'Hamster race' } } })])), []);
});

test('safety: materials unsafe under 3, sharp and food materials, hazards need a note and active supervision', () => {
  const toddler = run([activity('a', { shared: { ageBands: ['0-2', '3-5'], supervision: 'active' } })]);
  assert.match(errors(toddler).join('\n'), /material "paper" is not safe under 3/);
  const nearbyToddler = run([activity('b', { shared: { ageBands: ['0-2'], materials: ['scarf'] } })]);
  assert.match(errors(nearbyToddler).join('\n'), /ages 0-2 need supervision: active/);
  const sharp = run([activity('c', { shared: { materials: ['scissors'] } })]);
  assert.match(errors(sharp).join('\n'), /is sharp: add hazard "sharp"/);
  const food = run([activity('d', { shared: { materials: ['fruit'] } })]);
  assert.match(errors(food).join('\n'), /is food: add hazard "food-allergy"/);
  const hazard = run([activity('e', { shared: { hazards: ['water'] } })]);
  assert.match(errors(hazard).join('\n'), /need a safetyNote/);
  assert.match(errors(hazard).join('\n'), /need supervision: active/);
  const ok = run([
    activity('f', {
      shared: { hazards: ['water'], supervision: 'active' },
      text: { en: { safetyNote: 'Stay within reach.' }, fr: { safetyNote: 'Restez à portée.' }, es: { safetyNote: 'Quédate cerca.' }, ar: { safetyNote: 'ابقوا قريبين.' }, fa: { safetyNote: 'نزدیک بمانید.' }, pt: { safetyNote: 'Fique por perto.' } },
    }),
  ]);
  assert.deepEqual(errors(ok), []);
  const knifeToddler = run([activity('g', { shared: { ageBands: ['0-2'], materials: ['scarf'], hazards: ['heat'], supervision: 'active' }, text: { all: { safetyNote: 'x note' } } })]);
  assert.match(errors(knifeToddler).join('\n'), /heat or sharp hazards are not allowed for ages 0-2/);
  const unknown = run([activity('h', { shared: { materials: ['tablet-stand'] } })]);
  assert.match(errors(unknown).join('\n'), /unknown material "tablet-stand"/);
});

test('safetyNote must exist in every locale or none', () => {
  const partial = activity('a', { text: { en: { safetyNote: 'Careful.' } } });
  assert.match(errors(run([partial])).join('\n'), /safetyNote must be present in every locale/);
});

test('locale typography lint', () => {
  assert.equal(lintLocaleText('fa', 't', 'كتاب')[0].level, 'error');
  assert.equal(lintLocaleText('fa', 't', 'کتاب 3')[0].level, 'warning');
  assert.deepEqual(lintLocaleText('fa', 't', 'کتاب‌ها ۳'), []);
  assert.equal(lintLocaleText('fr', 't', 'Prêt ?')[0].level, 'warning');
  assert.deepEqual(lintLocaleText('fr', 't', 'Prêt ?'), []);
  assert.equal(lintLocaleText('ar', 't', 'Paper game').some((i) => i.level === 'error'), true);
});

test('catalog balance: every age band needs the minimum', () => {
  const entries = new Map([activity('a')]);
  const issues = checkBalance(entries, CATALOG_MINIMUMS, 'content/activities');
  assert.equal(issues.filter((i) => i.level === 'error').length, 5);
  assert.match(issues.map((i) => i.message).join('\n'), /age band 0-2 has 0 activities/);
});

test('data file is deterministic and matches its schema', () => {
  const a = activity('b-activity');
  const b = activity('a-activity', { shared: { ageBands: ['13-17', '6-8'] } });
  const one = serializeActivitiesData(buildActivitiesData(new Map([a, b]), MATERIALS));
  const two = serializeActivitiesData(buildActivitiesData(new Map([b, a]), MATERIALS));
  assert.equal(one, two);
  const data = JSON.parse(one);
  assert.deepEqual(data.activities.map((x) => x.id), ['a-activity', 'b-activity']);
  assert.deepEqual(data.activities[0].ageBands, ['6-8', '13-17']);
  assert.deepEqual(Object.keys(data.materials), ['paper']);
  assert.equal(data.activities[0].i18n.fa.translation, 'machine');
  assert.equal(activitiesDataSchema.safeParse(data).success, true);
});

test('the committed catalog passes every rule, including the launch balance', async () => {
  const { entries, issues } = await loadActivities(CONTENT_DIR);
  const mats = await loadMaterials(path.join(CONTENT_DIR, 'taxonomies', 'materials.yml'));
  assert.deepEqual(errors(issues), []);
  assert.deepEqual(errors(mats.issues), []);
  const all = validateActivities({ entries, materials: mats.materials, materialsFile: 'materials.yml', activitiesDir: 'content/activities' });
  assert.deepEqual(errors(all), []);
  assert.ok(entries.size >= CATALOG_MINIMUMS.total, `${entries.size} activities`);
});
