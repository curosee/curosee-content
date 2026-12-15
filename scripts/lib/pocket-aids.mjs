// Pocket aids: printable card sets (8 cards per set) in content/pocket-aids/<key>/index.<locale>.yml.
// Strict schema plus cross-locale and text checks, run by content:check.
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import yaml from 'js-yaml';
import { z } from 'zod';
import { DATE_RE, KEY_RE, LOCALES } from './config.mjs';
import { bodyHash } from './hash.mjs';
import { FORBIDDEN_PATTERNS, SUSPICIOUS_PATTERNS, findPatterns } from './patterns.mjs';
import { translationSchema } from './schema.mjs';

export const POCKET_AIDS_COLLECTION = 'pocket-aids';

/** 8 cards fill one A4 or Letter sheet (2 x 4, 95 x 65 mm). */
export const CARDS_PER_SET = 8;
/** Card text budget: body text stays at 12 pt or more on a 95 x 65 mm card in every locale. */
export const CARD_TITLE_MAX = 30;
export const CARD_FRONT_MAX = 120;
export const CARD_BACK_MAX = 120;

/** Who holds the card. The code prefix follows it (P1 parent, S1 self, H1 supporter, T1 teacher). */
export const PERSONAS = /** @type {const} */ (['parent', 'self', 'supporter', 'teacher']);
const PERSONA_PREFIX = { parent: 'P', self: 'S', supporter: 'H', teacher: 'T' };

/**
 * Age of the person the card is about: the child (parent sets), the holder (self sets) or the loved one (supporter
 * sets). Same age groups as the offline activity decks.
 */
export const CARD_AGE_BANDS = /** @type {const} */ (['3-5', '6-9', '10-12', '13-17', 'adults']);

/**
 * Icon keys: names in the app's illustration set (curosee/curosee.com design/illustrations/manifest.json, kinds
 * `glyph` and `sticker`). Add a key here only once the artwork exists in the app.
 */
export const ICON_KEYS = /** @type {const} */ ([
  'glyph-ball',
  'glyph-bike',
  'glyph-board-game',
  'glyph-book',
  'glyph-car',
  'glyph-cooking',
  'glyph-dinner',
  'glyph-do',
  'glyph-music',
  'glyph-paint',
  'glyph-phone-basket',
  'glyph-plant',
  'glyph-print',
  'glyph-puzzle',
  'glyph-sleep',
  'glyph-stick',
  'glyph-talk',
  'glyph-tent',
  'glyph-walk',
  'sticker-book',
  'sticker-heart',
  'sticker-leaf',
  'sticker-moon',
  'sticker-rainbow',
  'sticker-star',
  'sticker-sun',
]);

/** One line of plain text: printed as is, so no line breaks, Markdown, HTML or links. Also used by classroom kits. */
export const plainLine = (max) =>
  z
    .string()
    .min(1)
    .max(max)
    .regex(/^\S(?:.*\S)?$/, 'must be one line without leading or trailing spaces')
    .regex(/^[^<>*_`[\]{}\\|#]*$/, 'must be plain text (no Markdown or HTML)')
    .regex(/^(?!.*(?:https?:|www\.))/i, 'must not contain a link');

export const pocketCardSchema = z
  .object({
    id: z
      .string()
      .regex(/^[psht]\d-\d{2}$/, 'must be <set code>-<number>, for example p1-01')
      .describe('Stable id: set code in lower case, then the card number (01 to 08)'),
    icon: z.enum(ICON_KEYS).describe("Asset name in the app's illustration set"),
    ageBands: z.array(z.enum(CARD_AGE_BANDS)).min(1).describe('Ages the card suits'),
    title: plainLine(CARD_TITLE_MAX).describe('1 to 4 words'),
    front: plainLine(CARD_FRONT_MAX).describe('What to say or notice'),
    back: plainLine(CARD_BACK_MAX).describe('One concrete action'),
  })
  .strict();

export const pocketAidSetSchema = z
  .object({
    translationKey: z.string().regex(KEY_RE, 'must be ASCII kebab-case (a-z, 0-9, -)'),
    code: z.string().regex(/^[PSHT]\d$/, 'must be a set code such as P1, S3, H1 or T1'),
    persona: z.enum(PERSONAS),
    icon: z.enum(ICON_KEYS).describe('Cover icon'),
    title: plainLine(40),
    description: plainLine(160).min(50).describe('Cover text of the set, also used as the page description (120 to 160 characters)'),
    updated: z.string().regex(DATE_RE, 'must be a date YYYY-MM-DD'),
    sourceLocale: z.enum(LOCALES),
    translation: translationSchema,
    draft: z.boolean().optional(),
    draftReason: z.string().trim().min(1).optional(),
    cards: z.array(pocketCardSchema).length(CARDS_PER_SET),
  })
  .strict();

/**
 * Hash of the translatable text of a set. A translation stores the hash of the source it was made from
 * (translation.sourceHash, see scripts/pocket-aids-hash.mjs).
 * @param {any} set
 */
export function pocketAidHash(set) {
  const text = [set.title, set.description, ...(set.cards ?? []).flatMap((c) => [c?.id, c?.title, c?.front, c?.back])];
  return bodyHash(JSON.stringify(text));
}

/** Wording to avoid (content/guidelines/glossary.yml → terms.problematic-screen-use.avoid and avoid). */
const AVOID =
  /addict|\baccro\b|adicci|adict[oa]|إدمان|مدمن|اعتیاد|\bvici[aáo]|vício|zombie|zumbi|dopamin|\blazy\b|bad (?:parent|mother|father)|mauvaise? (?:parent|mère|père)|paresseu|perezos|preguiços|\bmau pai\b|\bmá mãe\b/i;

/** Directional formatting characters: the app sets `dir`, so copy must not carry its own marks. */
export const BIDI_MARKS = /[‎‏؜‪-‮⁦-⁩]/;

/** Script and typography rules per locale: [pattern that must not appear, message]. */
export const LOCALE_RULES = {
  en: [[/["']/, 'use typographic quotes (’ “ ”)']],
  fr: [
    [/["']/, 'use typographic quotes (’ « »)'],
    [/(?<![  ])[:;?!»]|«(?![  ])/, 'needs a non-breaking space before : ; ? ! » and after «'],
  ],
  es: [[/["']/, 'use typographic quotes (“ ”)']],
  pt: [[/["']/, 'use typographic quotes (“ ”)']],
  ar: [
    [/[,;?]/, 'use Arabic punctuation (، ؛ ؟)'],
    [/["']/, 'use « » quotes'],
    [/[a-z]/i, 'Latin letters in Arabic text'],
    [/[پچژگکی۰-۹]/, 'Persian letters or digits in Arabic text'],
  ],
  fa: [
    [/[,;?]/, 'use Persian punctuation (، ؛ ؟)'],
    [/["']/, 'use « » quotes'],
    [/[a-z]/i, 'Latin letters in Persian text'],
    [/[يكىة٠-٩]/, 'Arabic letters or digits in Persian text (use ی ک ه ۰-۹)'],
    [/[0-9]/, 'use Persian digits (۰-۹)'],
    [/معتاد/, 'wording to avoid (content/guidelines/glossary.yml)'],
  ],
};

/**
 * Validates content/pocket-aids. Every set needs all locales: a deck is printed as a whole, there is no fallback.
 * @param {string} contentDir
 * @param {{ error: (file: string, message: string) => void, warn: (file: string, message: string) => void }} report
 * @returns {Promise<Map<string, Map<string, any>>>} set key → locale → parsed set (also sets with errors)
 */
export async function checkPocketAids(contentDir, { error, warn }) {
  const dir = path.join(contentDir, POCKET_AIDS_COLLECTION);
  /** @type {Map<string, Map<string, any>>} */
  const sets = new Map();
  if (!existsSync(dir)) return sets;

  for (const dirent of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, dirent.name);
    if (dirent.name.startsWith('.')) continue;
    if (!dirent.isDirectory()) {
      error(full, `unexpected file; sets are content/${POCKET_AIDS_COLLECTION}/<key>/index.<locale>.yml`);
      continue;
    }
    const byLocale = new Map();
    sets.set(dirent.name, byLocale);
    for (const f of await readdir(full, { withFileTypes: true })) {
      if (f.name.startsWith('.')) continue;
      const file = path.join(full, f.name);
      const m = /^index\.([a-z]{2})\.yml$/.exec(f.name);
      if (!f.isFile() || !m || !LOCALES.includes(/** @type {any} */ (m[1]))) {
        error(file, `unexpected file; expected index.<${LOCALES.join('|')}>.yml`);
        continue;
      }
      let data;
      try {
        data = yaml.load(await readFile(file, 'utf8'), { schema: yaml.CORE_SCHEMA });
      } catch (e) {
        error(file, `invalid YAML: ${/** @type {Error} */ (e).message.split('\n')[0]}`);
        continue;
      }
      const result = pocketAidSetSchema.safeParse(data);
      if (!result.success) {
        for (const issue of result.error.issues) error(file, `${issue.path.join('.') || '(root)'}: ${issue.message}`);
      }
      if (data && typeof data === 'object') byLocale.set(m[1], data);
    }
    checkSet(full, dirent.name, byLocale, error, warn);
  }

  const codes = new Map();
  for (const [key, byLocale] of sets) {
    const code = [...byLocale.values()][0]?.code;
    if (!code) continue;
    if (codes.has(code)) error(path.join(dir, key), `set code ${code} is already used by ${codes.get(code)}`);
    codes.set(code, key);
  }
  return sets;
}

/**
 * @param {string} dir @param {string} key @param {Map<string, any>} byLocale
 * @param {(file: string, message: string) => void} error @param {(file: string, message: string) => void} warn
 */
function checkSet(dir, key, byLocale, error, warn) {
  for (const locale of LOCALES) {
    if (!byLocale.has(locale)) error(dir, `missing or unreadable index.${locale}.yml (pocket aids need every locale)`);
  }
  const any = [...byLocale.values()][0];
  if (!any) return;
  const sourceLocale = any.sourceLocale;
  const source = byLocale.get(sourceLocale);
  if (!source) error(dir, `sourceLocale "${sourceLocale}" has no file index.${sourceLocale}.yml`);
  const sourceHash = source ? pocketAidHash(source) : null;

  for (const [locale, set] of byLocale) {
    const file = path.join(dir, `index.${locale}.yml`);
    const cards = Array.isArray(set.cards) ? set.cards : [];
    if (set.translationKey !== key) error(file, `translationKey "${set.translationKey}" must equal the folder name "${key}"`);
    if (set.sourceLocale !== sourceLocale) error(file, `sourceLocale "${set.sourceLocale}" differs from other locales ("${sourceLocale}")`);
    const prefix = PERSONA_PREFIX[/** @type {keyof typeof PERSONA_PREFIX} */ (set.persona)];
    if (prefix && typeof set.code === 'string' && !set.code.startsWith(prefix)) error(file, `code ${set.code}: ${set.persona} sets start with ${prefix}`);
    if (set.draft === true && !set.draftReason) error(file, 'draft: true needs a draftReason');
    if (typeof set.description === 'string' && set.description.length < 120) warn(file, `description is ${set.description.length} characters (aim for 120–160)`);

    const status = set.translation?.status;
    if (locale === sourceLocale && status !== 'source') error(file, 'the sourceLocale file must have translation.status: source');
    if (locale !== sourceLocale) {
      if (status === 'source') error(file, `translation.status is "source" but sourceLocale is ${sourceLocale}`);
      if (!set.translation?.sourceHash) error(file, 'translation.sourceHash is missing (npm run pocket-aids:hash)');
      else if (sourceHash && set.translation.sourceHash !== sourceHash) {
        warn(file, `translation is stale: the source changed since translation (sourceHash ${set.translation.sourceHash} != ${sourceHash})`);
      }
    }

    const expectedIds = cards.map((_, i) => `${String(set.code).toLowerCase()}-${String(i + 1).padStart(2, '0')}`);
    cards.forEach((card, i) => {
      if (card?.id !== expectedIds[i]) error(file, `cards.${i}.id is "${card?.id}", expected "${expectedIds[i]}"`);
      if (Array.isArray(card?.ageBands) && new Set(card.ageBands).size !== card.ageBands.length) error(file, `cards.${i}.ageBands has duplicates`);
    });

    if (source && set !== source) {
      for (const field of ['code', 'persona', 'icon', 'draft']) {
        if (set[field] !== source[field]) error(file, `${field} differs from index.${sourceLocale}.yml`);
      }
      cards.forEach((card, i) => {
        const other = source.cards?.[i];
        if (!card || !other) return;
        if (card.icon !== other.icon) error(file, `cards.${i}.icon differs from index.${sourceLocale}.yml`);
        if (JSON.stringify(card.ageBands) !== JSON.stringify(other.ageBands)) error(file, `cards.${i}.ageBands differs from index.${sourceLocale}.yml`);
        for (const field of ['front', 'back']) {
          if (card[field] && card[field] === other[field]) error(file, `cards.${i}.${field} is not translated`);
        }
      });
    }

    for (const [where, text] of textFields(set, cards)) {
      for (const hit of findPatterns(text, FORBIDDEN_PATTERNS)) error(file, `${hit.message} in ${where}`);
      for (const hit of findPatterns(text, SUSPICIOUS_PATTERNS)) error(file, `${hit.message} in ${where}`);
      const avoided = AVOID.exec(text);
      if (avoided) error(file, `"${avoided[0]}" in ${where}: wording to avoid (content/guidelines/glossary.yml)`);
      if (BIDI_MARKS.test(text)) error(file, `manual direction mark in ${where} (the app sets dir)`);
      for (const [re, message] of LOCALE_RULES[/** @type {keyof typeof LOCALE_RULES} */ (locale)] ?? []) {
        if (re.test(text)) error(file, `${where}: ${message}`);
      }
    }
  }
}

/** @param {any} set @param {any[]} cards @returns {[string, string][]} */
function textFields(set, cards) {
  /** @type {[string, unknown][]} */
  const all = [
    ['title', set.title],
    ['description', set.description],
    ...cards.flatMap((c, i) => /** @type {[string, unknown][]} */ (['title', 'front', 'back'].map((f) => [`cards.${i}.${f}`, c?.[f]]))),
  ];
  return /** @type {[string, string][]} */ (all.filter(([, v]) => typeof v === 'string'));
}
