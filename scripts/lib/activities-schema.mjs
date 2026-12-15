// Offline activity catalog: vocabularies, strict zod schemas and catalog rules.
//
// Store: content/activities/<id>/index.<locale>.md, frontmatter only (no body). Shared fields (ageBands, setting,
// materials, ...) are copied unchanged into every locale file; content:check fails when they differ from the
// source locale. Translated fields: title, summary, steps, offlineNudge, safetyNote.
// Material keys and their labels in every locale (LOCALES) live in content/taxonomies/materials.yml, with safety flags.
//
// The app imports the generated data/activities.json (npm run activities:build), not the Markdown files.
// JSON Schemas: schema/activity.frontmatter.schema.json, schema/materials.schema.json, schema/activities.data.schema.json.
import { z } from 'zod';
import { KEY_RE, LOCALES } from './config.mjs';

export const AGE_BANDS = /** @type {const} */ (['0-2', '3-5', '6-8', '9-12', '13-17']);
export const SETTINGS = /** @type {const} */ (['indoor', 'outdoor', 'both']);
/** Seasons are by the family's own climate and hemisphere; `any` means all year and stands alone. */
export const SEASONS = /** @type {const} */ (['any', 'spring', 'summer', 'autumn', 'winter']);
export const OCCASIONS = /** @type {const} */ (['rainy-day', 'bedtime', 'dinner', 'car', 'weekend', 'morning', 'after-school', 'waiting']);
export const ENERGY = /** @type {const} */ (['calm', 'moderate', 'active']);
/** pair: one adult and one child. family: the household together. group: with friends or cousins. */
export const WHO = /** @type {const} */ (['pair', 'family', 'group']);
export const PREP = /** @type {const} */ (['none', 'light', 'some']);
/** nearby: an adult is in the room or garden. active: an adult takes part or watches the whole time. */
export const SUPERVISION = /** @type {const} */ (['nearby', 'active']);
export const SKILLS = /** @type {const} */ ([
  'connection',
  'conversation',
  'creativity',
  'imagination',
  'language',
  'literacy',
  'numeracy',
  'science',
  'nature',
  'music',
  'movement',
  'fine-motor',
  'gross-motor',
  'sensory',
  'calm',
  'emotions',
  'cooking',
  'life-skills',
  'problem-solving',
  'cooperation',
  'observation',
  'memory',
]);
/** Risks that need a safetyNote and active supervision. Open flames are not allowed in the catalog at all. */
export const HAZARDS = /** @type {const} */ (['water', 'heat', 'sharp', 'road', 'dark', 'sun', 'food-allergy']);
/** Screen categories of the app's screen-time calculator (src/lib/screen-time.ts) that an activity can replace. */
export const PAIRS_WITH = /** @type {const} */ (['social', 'video', 'gaming', 'browsing']);

/**
 * Activity pictograms. AVAILABLE ones exist in the app (curosee.com design/illustrations, `glyph-<name>`);
 * PLANNED ones still need drawing (about 40 in total, visuals.md VIS-02). content:check warns on planned glyphs.
 */
export const GLYPHS_AVAILABLE = /** @type {const} */ ([
  'board-game',
  'book',
  'bike',
  'ball',
  'cooking',
  'music',
  'paint',
  'walk',
  'plant',
  'puzzle',
  'tent',
  'sleep',
  'phone-basket',
  'dinner',
  'car',
  'talk',
]);
export const GLYPHS_PLANNED = /** @type {const} */ ([
  'theater',
  'star',
  'sun',
  'snowflake',
  'leaf',
  'rain',
  'water',
  'baby',
  'blocks',
  'dance',
  'stretch',
  'letter',
  'paper-plane',
  'heart',
  'hide',
  'bucket',
  'ear',
  'socks',
  'bubbles',
  'question',
  'scissors',
  'cloud',
  'bowl',
  'lantern',
]);
export const GLYPHS = /** @type {const} */ ([...GLYPHS_AVAILABLE, ...GLYPHS_PLANNED]);

/** Catalog balance (visuals.md PRN-09). Age bands are errors; the rest are warnings. */
export const CATALOG_MINIMUMS = {
  total: 60,
  perAgeBand: 12,
  setting: { indoor: 15, outdoor: 10 },
  occasion: { 'rainy-day': 6, bedtime: 6, dinner: 6, car: 5, weekend: 8 },
  seasonal: 8,
};

export const LIMITS = {
  title: 60,
  summary: { min: 30, max: 180 },
  step: 220,
  steps: { min: 3, max: 6 },
  offlineNudge: 140,
  safetyNote: 220,
  durationMin: { min: 5, max: 180 },
};

/** Fields that must be identical in every locale file of an activity. */
export const SHARED_FIELDS = /** @type {const} */ ([
  'id',
  'ageBands',
  'durationMin',
  'durationMax',
  'setting',
  'season',
  'occasions',
  'energy',
  'who',
  'prep',
  'supervision',
  'skills',
  'materials',
  'hazards',
  'glyph',
  'pairsWith',
  'sourceLocale',
  'draft',
]);
/** Translated fields; translation.sourceHash covers these (scripts/lib/activities.mjs activityHash). */
export const TRANSLATED_FIELDS = /** @type {const} */ (['title', 'summary', 'steps', 'offlineNudge', 'safetyNote']);

const key = z.string().regex(KEY_RE, 'must be ASCII kebab-case (a-z, 0-9, -)');
const locale = z.enum(LOCALES);

/** Plain one-line text: no Markdown links, HTML, URLs or line breaks (cards and PDFs render it as text). */
const plain = (max, min = 1) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((s) => !/[\r\n]/.test(s), 'must be a single line')
    .refine((s) => !/[<>]|\]\(|https?:|www\./i.test(s), 'plain text only (no HTML, Markdown links or URLs)');

/** Non-empty array of unique enum values. */
const uniqueList = (values, min = 1) =>
  z
    .array(z.enum(values))
    .min(min)
    .refine((a) => new Set(a).size === a.length, 'values must be unique');

const translationSchema = z
  .object({
    status: z.enum(['source', 'machine', 'reviewed']),
    sourceHash: z
      .string()
      .regex(/^[0-9a-f]{16}$/)
      .optional()
      .describe('activityHash of the source-locale translated fields this translation was made from'),
    reviewedBy: z.string().trim().min(1).optional(),
  })
  .strict();

export const activitySchema = z
  .object({
    id: key.describe('Equals the folder name; stable, never renamed'),
    title: plain(LIMITS.title).describe('Card title'),
    summary: plain(LIMITS.summary.max, LIMITS.summary.min).describe('One sentence: what you do and why it is fun'),
    steps: z.array(plain(LIMITS.step)).min(LIMITS.steps.min).max(LIMITS.steps.max).describe('3-6 short imperative steps'),
    ageBands: uniqueList(AGE_BANDS),
    durationMin: z.number().int().min(LIMITS.durationMin.min).max(LIMITS.durationMin.max).describe('Minutes, lower bound'),
    durationMax: z.number().int().min(LIMITS.durationMin.min).max(240).optional().describe('Minutes, upper bound'),
    setting: z.enum(SETTINGS),
    season: uniqueList(SEASONS).refine((a) => !a.includes('any') || a.length === 1, '"any" cannot be combined with other seasons'),
    occasions: uniqueList(OCCASIONS, 0),
    energy: z.enum(ENERGY),
    who: uniqueList(WHO),
    prep: z.enum(PREP),
    supervision: z.enum(SUPERVISION),
    skills: uniqueList(SKILLS).refine((a) => a.length <= 4, 'at most 4 skills'),
    materials: z
      .array(key)
      .refine((a) => new Set(a).size === a.length, 'values must be unique')
      .describe('Keys of content/taxonomies/materials.yml (common household items only); empty when nothing is needed'),
    hazards: uniqueList(HAZARDS, 0).optional(),
    glyph: z.enum(GLYPHS),
    pairsWith: uniqueList(PAIRS_WITH, 0).optional(),
    offlineNudge: plain(LIMITS.offlineNudge).describe('One-line prompt that gets the family off screens and into the activity'),
    safetyNote: plain(LIMITS.safetyNote).optional(),
    sourceLocale: locale,
    translation: translationSchema,
    draft: z.boolean().optional(),
    draftReason: z.string().trim().min(1).optional(),
  })
  .strict()
  .refine((a) => a.durationMax === undefined || a.durationMax >= a.durationMin, {
    message: 'durationMax must be >= durationMin',
    path: ['durationMax'],
  });

/** content/taxonomies/materials.yml */
export const materialsSchema = z.record(
  key,
  z
    .object({
      labels: z.object(Object.fromEntries(LOCALES.map((l) => [l, plain(60)]))).strict(),
      under3: z.boolean().describe('Safe to hand to a child under 3 (no choking, cord or sharp-point risk)'),
      sharp: z.boolean().optional().describe('Cuts or pokes: needs a safetyNote and active supervision'),
      food: z.boolean().optional().describe('Food item: needs the food-allergy hazard and a safetyNote'),
      nature: z.boolean().optional().describe('Found outdoors (leaves, sticks), not bought'),
    })
    .strict(),
);

const localizedActivity = z
  .object({
    title: z.string(),
    summary: z.string(),
    steps: z.array(z.string()),
    offlineNudge: z.string(),
    safetyNote: z.string().optional(),
    translation: z.enum(['source', 'machine', 'reviewed']),
  })
  .strict();

/** data/activities.json: the deterministic file the app imports (generated, do not edit). */
export const activitiesDataSchema = z
  .object({
    $comment: z.string(),
    schemaVersion: z.literal(1),
    locales: z.array(locale),
    ageBands: z.array(z.enum(AGE_BANDS)),
    materials: z.record(key, z.object({ labels: z.record(locale, z.string()), under3: z.boolean() }).strict()),
    activities: z.array(
      z
        .object({
          id: key,
          ageBands: z.array(z.enum(AGE_BANDS)),
          durationMin: z.number().int(),
          durationMax: z.number().int(),
          setting: z.enum(SETTINGS),
          season: z.array(z.enum(SEASONS)),
          occasions: z.array(z.enum(OCCASIONS)),
          energy: z.enum(ENERGY),
          who: z.array(z.enum(WHO)),
          prep: z.enum(PREP),
          supervision: z.enum(SUPERVISION),
          skills: z.array(z.enum(SKILLS)),
          materials: z.array(key),
          hazards: z.array(z.enum(HAZARDS)),
          glyph: z.enum(GLYPHS),
          glyphAvailable: z.boolean(),
          pairsWith: z.array(z.enum(PAIRS_WITH)),
          sourceLocale: locale,
          i18n: z.record(locale, localizedActivity),
        })
        .strict(),
    ),
  })
  .strict();
