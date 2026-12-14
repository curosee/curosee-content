// Classroom kits for primary teachers (ages 6 to 12): content/classroom/<key>/index.<locale>.yml, checked against the
// claims list content/guidelines/classroom.yml. Field reference: docs/classroom/format.md. Rules for writers and
// checkers: docs/classroom/standard.md. Run by content:check.
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import yaml from 'js-yaml';
import { z } from 'zod';
import { DATE_RE, HTTPS_URL_RE, KEY_RE, LOCALES } from './config.mjs';
import { bodyHash } from './hash.mjs';
import { FORBIDDEN_PATTERNS, SUSPICIOUS_PATTERNS, findPatterns } from './patterns.mjs';
import { BIDI_MARKS, ICON_KEYS, LOCALE_RULES, plainLine as line } from './pocket-aids.mjs';

export const CLASSROOM_COLLECTION = 'classroom';
export const CLASSROOM_GUIDELINE = 'content/guidelines/classroom.yml';
export const CLASSROOM_REVIEWS_DIR = 'docs/classroom/reviews';
const CRISIS_GUIDELINE = 'content/guidelines/crisis-resources.yml';

/** Kits are written in French first; other languages are added when written (no fallback, no missing-locales.yml). */
export const CLASSROOM_SOURCE_LOCALE = 'fr';
export const KINDS = /** @type {const} */ (['session', 'challenge', 'meeting']);
export const KIT_STATUSES = /** @type {const} */ (['pilot', 'published']);
export const BLOCK_TYPES = /** @type {const} */ (['say', 'fact', 'draw', 'write', 'choose', 'goal', 'track']);
export const TRACKER_DAYS = [5, 7, 10];
/** Words a child reads on one pupil sheet, title and fact statements included (docs/classroom/standard.md). */
export const PUPIL_WORDS = { a: 70, b: 200 };
/** Words of a session's teacher steps: what fits on one teacher page. */
export const SESSION_STEP_WORDS = 330;

/** Teacher parts, pupil sheets and other parts by kind (design §1, "Parts by kind"). */
export const PARTS_BY_KIND = {
  session: { parts: 1, pupil: true, poster: true, tracker: 'optional' },
  challenge: { parts: 3, pupil: true, poster: true, tracker: true },
  meeting: { parts: 1, pupil: false, poster: false, tracker: false },
};

const key = z.string().regex(KEY_RE, 'must be ASCII kebab-case (a-z, 0-9, -)');
const isoDate = z
  .string()
  .regex(DATE_RE, 'must be a date YYYY-MM-DD')
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d), 'must be a real date');
const httpsUrl = z.string().regex(HTTPS_URL_RE, 'must be an https:// URL (no credentials, spaces or backslashes)').max(2048);
/** Icons of kits and pupil options: the glyph pictograms only (the app's CLASSROOM_GLYPHS), no stickers. */
export const CLASSROOM_GLYPHS = ICON_KEYS.filter((k) => k.startsWith('glyph-'));
const icon = z.enum(/** @type {[string, ...string[]]} */ (CLASSROOM_GLYPHS));
const blockId = z.string().regex(KEY_RE, 'must be ASCII kebab-case (a-z, 0-9, -)').max(40).describe('Same in every language');
const int = (min, max) => z.number().int().min(min).max(max);

// Pupil blocks -------------------------------------------------------------------------------------------------------

const option = z.object({ label: line(40), icon: icon.optional() }).strict();
const prompt = line(120);

export const pupilBlockSchema = z.discriminatedUnion('type', [
  z.object({ id: blockId, type: z.literal('say'), text: line(200).describe('A short text or question to read') }).strict(),
  z.object({ id: blockId, type: z.literal('fact'), claim: key.describe('Claim id in classroom.yml; its statement prints word for word') }).strict(),
  z.object({ id: blockId, type: z.literal('draw'), prompt, size: z.enum(['s', 'm', 'l']) }).strict(),
  z.object({ id: blockId, type: z.literal('write'), prompt, lines: int(1, 6) }).strict(),
  z
    .object({ id: blockId, type: z.literal('choose'), prompt, options: z.array(option).min(2).max(6), many: z.boolean().optional().describe('Tick several (default: one)') })
    .strict(),
  z.object({ id: blockId, type: z.literal('goal'), prompt, options: z.array(option).max(4).optional(), lines: int(0, 6).describe('0 when the child only picks an option') }).strict(),
  z.object({ id: blockId, type: z.literal('track'), prompt }).strict(),
]);

const pupilLevel = z.object({ title: line(50), blocks: z.array(pupilBlockSchema).min(2).max(6) }).strict();

// Kit ----------------------------------------------------------------------------------------------------------------

const step = z
  .object({
    minutes: int(1, 60),
    title: line(50),
    do: line(320),
    ask: z.array(line(120)).max(3).optional(),
    listenFor: z.array(line(120)).max(3).optional(),
    keep: z.boolean().optional().describe('This step must not be dropped'),
    move: z.boolean().optional().describe('This step is the movement break'),
  })
  .strict();

const part = z.object({ title: line(50).optional().describe('Needed when there is more than one part'), steps: z.array(step).min(3).max(7) }).strict();

const kitObject = z
  .object({
    translationKey: key,
    kind: z.enum(KINDS),
    order: int(0, 999),
    status: z.enum(KIT_STATUSES).describe('pilot and published are both public; pilot prints "trial version"'),
    draft: z.boolean().optional().describe('true in the French file hides the kit in every language; in another file, that language only'),
    draftReason: line(200).optional(),
    minutes: int(20, 60),
    updated: isoDate,
    sourceLocale: z.enum([CLASSROOM_SOURCE_LOCALE]),
    translation: z
      .object({
        status: z.enum(['source', 'machine', 'reviewed']).describe('Only a person sets reviewed'),
        sourceHash: z.string().regex(/^[0-9a-f]{16}$/).optional().describe('Hash of the French file this translation was made from (npm run classroom:hash)'),
        reviewedBy: z.string().trim().min(1).max(120).optional(),
      })
      .strict(),
    icon,
    title: line(50),
    bigIdea: line(120),
    skill: line(120),
    description: line(160).min(120).describe('120 to 160 characters, for search and cards'),
    claims: z.array(key).max(12).optional().describe('Claim ids in classroom.yml; at least one for a session'),
    programme: z
      .array(z.object({ place: line(80), text: line(240), url: httpsUrl }).strict())
      .max(6)
      .optional()
      .describe("Programme lines for this language's countries"),
    teacher: z
      .object({
        goal: line(160),
        materials: z.array(line(80)).max(6).optional(),
        parts: z.array(part).min(1).max(3),
        levels: z.object({ a: line(240), b: line(240) }).strict().describe('How to run it with ages 6 to 8 (a) and 9 to 12 (b); for a meeting, with their parents'),
        watchFor: z.array(line(160)).min(1).max(4),
        why: z
          .array(z.object({ text: line(320), claim: key.optional() }).strict())
          .max(5)
          .optional(),
      })
      .strict(),
    pupil: z.object({ a: pupilLevel, b: pupilLevel }).strict().optional().describe('a: ages 6 to 8, b: ages 9 to 12'),
    poster: z
      .object({ headline: line(80), lines: z.array(line(120)).max(3).optional(), writeIn: int(0, 6).optional(), claim: key.optional() })
      .strict()
      .optional(),
    tracker: z
      .object({
        title: line(50),
        unit: line(40),
        how: line(160),
        days: int(5, 10).refine((d) => TRACKER_DAYS.includes(d), 'must be 5, 7 or 10'),
      })
      .strict()
      .optional()
      .describe('A class total only, never a row per pupil'),
    family: z
      .object({
        title: line(60),
        message: line(240),
        claim: key.optional(),
        together: z.object({ title: line(60), steps: z.array(line(160)).min(2).max(4) }).strict(),
        choices: z.array(line(120)).min(2).max(3).optional(),
        slip: line(160).optional().describe('Return-slip sentence; never asks for hours, devices or rules'),
        related: key.optional().describe('Slug of a library printable'),
      })
      .strict(),
    show: z
      .array(z.object({ title: line(60), text: line(240) }).strict())
      .max(8)
      .optional(),
  })
  .strict();

/**
 * One language file of a kit. The kind decides which parts exist (PARTS_BY_KIND); the cross-file rules (French source,
 * same blocks in every language, claims, words, figures) are in checkClassroom.
 */
export const classroomKitSchema = kitObject
  .superRefine((kit, ctx) => {
    const rule = PARTS_BY_KIND[kit.kind];
    const add = (p, message) => ctx.addIssue({ code: 'custom', path: p, message });
    const parts = kit.teacher.parts;
    const label = { session: 'a session', challenge: 'a challenge', meeting: 'a meeting' }[kit.kind];
    if (parts.length !== rule.parts) {
      add(['teacher', 'parts'], kit.kind === 'challenge' ? 'a challenge has 3 parts (before, each day, after)' : `${label} has 1 part`);
    }
    if (parts.length > 1) parts.forEach((p, i) => p.title || add(['teacher', 'parts', i, 'title'], 'needed when there is more than one part'));
    if (rule.pupil && !kit.pupil) add(['pupil'], `${label} needs a pupil sheet (levels a and b)`);
    if (!rule.pupil && kit.pupil) add(['pupil'], `${label} has no pupil sheet`);
    if (rule.poster && !kit.poster) add(['poster'], `${label} needs a poster`);
    if (!rule.poster && kit.poster) add(['poster'], `${label} has no poster`);
    if (rule.tracker === true && !kit.tracker) add(['tracker'], `${label} needs a tracker`);
    if (rule.tracker === false && kit.tracker) add(['tracker'], `${label} has no tracker`);
    if (kit.kind === 'session' && !kit.claims?.length) add(['claims'], 'a session names at least one claim');
    if (kit.kind === 'challenge') {
      if (kit.tracker && kit.tracker.days !== 10) add(['tracker', 'days'], 'a challenge tracker has 10 days (the sheet says where to stop for a one-week challenge)');
      if (!kit.family.choices) add(['family', 'choices'], 'a challenge family sheet has 2 or 3 choices (the family options)');
    }
    if (kit.claims && new Set(kit.claims).size !== kit.claims.length) add(['claims'], 'a claim is listed twice');
    for (const level of /** @type {const} */ (['a', 'b'])) {
      const blocks = kit.pupil?.[level]?.blocks ?? [];
      const seen = new Set();
      for (const b of blocks) {
        if (seen.has(b.id)) add(['pupil', level, 'blocks'], `block id "${b.id}" is used twice`);
        seen.add(b.id);
      }
      blocks.forEach((b, i) => b.type === 'goal' && !b.options?.length && !b.lines && add(['pupil', level, 'blocks', i, 'lines'], 'a goal needs options or lines to write my own'));
      blocks.forEach((b, i) => b.type === 'track' && !kit.tracker && add(['pupil', level, 'blocks', i], 'a track block needs a tracker (its boxes are the tracker days)'));
      if (kit.kind === 'challenge' && kit.pupil && !blocks.some((b) => b.type === 'track')) add(['pupil', level, 'blocks'], 'a challenge needs a track block in each level');
    }
  })
  .describe(
    'content/classroom/<key>/index.<locale>.yml. Parts by kind: session = 1 teacher part, pupil, poster, family, ' +
      'at least one claim, tracker optional; challenge = 3 named parts, pupil with a track block in each level, poster, ' +
      'tracker of 10 days, family with 2 or 3 choices; meeting = 1 part, family; no pupil, poster or tracker. ' +
      'tracker.days is 5, 7 or 10. Block ids are unique in a level; a track block needs a tracker; a goal needs options or lines.',
  );

// classroom.yml ------------------------------------------------------------------------------------------------------

/** Text per language: French is required, the other languages are added with their kits. */
const perLocale = (inner) => z.object(Object.fromEntries(LOCALES.map((l) => [l, l === CLASSROOM_SOURCE_LOCALE ? inner : inner.optional()]))).strict();
const perLocaleOptional = (inner) => z.object(Object.fromEntries(LOCALES.map((l) => [l, inner.optional()]))).strict();

export const classroomClaimSchema = z
  .object({
    id: key,
    verdict: z.enum(['solid', 'careful']).describe('careful: print only the wording given here'),
    statement: perLocale(line(200)).describe('The wording a child may read, word for word'),
    teacherNote: perLocale(line(400)),
    sources: z
      .array(
        z
          .object({
            title: line(240),
            url: httpsUrl,
            opened: isoDate.describe('The day the source was opened again'),
            read: z.enum(['full', 'abstract']),
          })
          .strict(),
      )
      .min(1)
      .max(8),
  })
  .strict();

export const classroomGuidelineSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.literal('classroom'),
    lastVerified: isoDate.optional(),
    reviewEvery: line(40).optional(),
    status: line(40).optional(),
    claims: z.array(classroomClaimSchema).min(1).max(80),
    safeguarding: perLocale(z.array(line(400)).min(1).max(4)).describe('The box on every teacher sheet, 1 to 4 paragraphs: no phone number'),
    avoid: perLocale(z.array(line(60)).min(1).max(100)).describe('Words refused in pupil, poster, tracker and family text (a word and any longer word it starts)'),
    links: perLocaleOptional(z.array(z.object({ name: line(80), url: httpsUrl, text: line(160) }).strict()).max(12)).optional(),
  })
  .strict()
  .describe('content/guidelines/classroom.yml: claims, safeguarding box, words to avoid and outside links for classroom kits');

// Text rules ---------------------------------------------------------------------------------------------------------

/** Words of a text: split on whitespace (ZWNJ is not whitespace, so it does not split a word); bare punctuation is not a word. */
export function countWords(text) {
  return String(text ?? '')
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** Arabic-Indic and Persian digits as Latin ones, one character for one, so match positions stay the same. */
const latinDigits = (text) => text.replace(/[٠-٩۰-۹]/g, (d) => String((d.charCodeAt(0) - 0x0660) % 0x90));

const SPACE = '[\\s\\u00A0\\u202F-]';
const NOT_LETTER_BEFORE = '(?<![\\p{L}\\p{N}])';
/** After an hour or minute word: no letter (a digit may follow, as in 20h30). */
const NOT_LETTER_AFTER = '(?!\\p{L})';
/** Hour and minute words in the five languages (digits may be followed directly by h or min: 20h30, 45min). */
const TIME_UNITS = [
  'hours?', 'hrs?', 'minutes?', 'mins?', 'h', 'mn',
  'heures?',
  'horas?', 'minutos?',
  'ساعة', 'ساعه', 'ساعات', 'ساعتين', 'ساعتان', 'دقيقة', 'دقائق', 'دقيقتين', 'دقيقتان',
  'ساعت', 'دقیقه',
].join('|');
/** Number words that come before an hour or minute word. */
const NUMBER_WORDS = [
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'fifteen', 'twenty', 'thirty', 'forty', 'forty-five', 'sixty', 'ninety', 'half', 'an',
  'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'quinze', 'vingt', 'trente', 'quarante', 'soixante', 'demi', 'demie', 'une',
  'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'quince', 'veinte', 'treinta', 'cuarenta', 'sesenta', 'media', 'medio', 'una',
  'ثلاث', 'ثلاثة', 'أربع', 'أربعة', 'خمس', 'خمسة', 'ست', 'ستة', 'سبع', 'سبعة', 'ثماني', 'ثمان', 'ثمانية', 'تسع', 'تسعة', 'عشر', 'عشرة', 'عشرين', 'عشرون', 'ثلاثين', 'ثلاثون', 'ستين', 'ستون', 'نصف', 'ربع',
  'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه', 'ده', 'یازده', 'دوازده', 'پانزده', 'بیست', 'سی', 'چهل', 'شصت', 'نیم',
].join('|');
/** "une minute", "a minute", "una minuta": the article alone counts only before an hour word. */
const ARTICLE_ONLY = /^(?:an|une|una)$/i;
const TIME_FIGURE_RES = [
  new RegExp(`${NOT_LETTER_BEFORE}\\d+(?:[.,]\\d+)?${SPACE}*(?:${TIME_UNITS})${NOT_LETTER_AFTER}`, 'iu'),
  new RegExp(`${NOT_LETTER_BEFORE}(?:${NUMBER_WORDS})${SPACE}+(?:${TIME_UNITS})${NOT_LETTER_AFTER}`, 'giu'),
  // Arabic: a dual is a number by itself; "one hour" puts the number after the noun.
  new RegExp(`${NOT_LETTER_BEFORE}(?:ساعتين|ساعتان|دقيقتين|دقيقتان|(?:ساعة|دقيقة)\\s+واحدة)${NOT_LETTER_AFTER}`, 'u'),
];

/**
 * A number followed by an hour or minute word ("9 heures", "two hours", "۹ ساعت", "20h30"), or null.
 * Figures reach pupil, poster, tracker and family text only through a claim.
 * @returns {string | null} the words found
 */
export function findTimeFigure(text) {
  const t = latinDigits(String(text ?? '').normalize('NFC'));
  for (const re of TIME_FIGURE_RES) {
    re.lastIndex = 0;
    for (let m = re.exec(t); m; m = re.global ? re.exec(t) : null) {
      const [first, ...rest] = m[0].split(/[\s  -]+/);
      const unit = rest.join(' ');
      if (re.global && ARTICLE_ONLY.test(first) && !/^(?:hour|heure|hora)$/i.test(unit)) continue;
      return String(text).slice(m.index, m.index + m[0].length);
    }
  }
  return null;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_RANGE_RE = /^(?:19|20)\d\d\s*[-–]\s*(?:19|20)?\d\d$/;

/**
 * A digit run that looks like a phone number (7 or more digits in groups, or + and 5 or more), or a number listed in
 * crisis-resources.yml (3 digits or more; a 3-digit one followed by a word is a count), or null. Years, year ranges and dates are not phone numbers.
 * @param {string} text @param {Set<string>} helpNumbers digits of the numbers in crisis-resources.yml
 * @returns {{ match: string, help: boolean } | null}
 */
export function findPhoneNumber(text, helpNumbers) {
  const t = latinDigits(String(text ?? ''));
  for (const m of t.matchAll(/(?<![\d])\+?\d+(?:[ .\-  ]\d+)*(?![\d])/g)) {
    const raw = m[0];
    const digits = raw.replace(/\D/g, '');
    const original = String(text).slice(m.index, m.index + raw.length);
    // A 3-digit number followed by a word is a count ("117 études"), not a number to call.
    const count = digits.length === 3 && /^[\s\u00A0\u202F]*\p{L}/u.test(t.slice(m.index + raw.length));
    if (digits.length >= 3 && helpNumbers.has(digits) && !count) return { match: original, help: true };
    if (ISO_DATE_RE.test(raw) || YEAR_RANGE_RE.test(raw)) continue;
    const groups = raw.replace(/^\+/, '').split(/[ .\-  ]/);
    const singles = groups.filter((g) => g.length === 1).length;
    if (singles <= 1 && (digits.length >= 7 || (raw.startsWith('+') && digits.length >= 5))) return { match: original, help: false };
  }
  return null;
}

/** A gap to fill in (___, _ _ _, ....., ……), or null. Pupil sheets ask for full sentences or drawings. */
export function findGap(text) {
  return /_{2,}|_(?:\s_){2,}|\.{4,}|…{2,}/.exec(String(text ?? ''))?.[0] ?? null;
}

/** The first word of `words` (or a longer word it starts) in the text, or null. */
export function findAvoided(text, words) {
  const t = String(text ?? '').normalize('NFC');
  for (const w of words) {
    const escaped = w.normalize('NFC').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = new RegExp(`${NOT_LETTER_BEFORE}${escaped}[\\p{L}\\p{M}]*`, 'iu').exec(t);
    if (m) return m[0];
  }
  return null;
}

// Hash ---------------------------------------------------------------------------------------------------------------

/** Fields that are not translated text: they do not change the hash. */
const META_FIELDS = ['translationKey', 'order', 'status', 'draft', 'updated', 'sourceLocale', 'translation', 'programme'];

/**
 * Hash of a kit's text and structure. A translation stores the French file's hash in translation.sourceHash
 * (npm run classroom:hash); a review record stores the hash of the file it checked.
 * @param {any} kit
 */
export function classroomKitHash(kit) {
  const rest = Object.fromEntries(Object.entries(kit ?? {}).filter(([k]) => !META_FIELDS.includes(k)));
  return bodyHash(JSON.stringify(rest));
}

// Text of a kit ------------------------------------------------------------------------------------------------------

/**
 * Every text field of a kit: [where, text, read by children or families?].
 * Children and families read the pupil sheets, poster, tracker, family sheet, pages to show, title and big idea.
 * @param {any} kit @returns {[string, string, boolean][]}
 */
export function kitTexts(kit) {
  /** @type {[string, unknown, boolean][]} */
  const out = [];
  const add = (where, value, child = false) => {
    if (Array.isArray(value)) value.forEach((v, i) => add(`${where}.${i}`, v, child));
    else out.push([where, value, child]);
  };
  add('title', kit.title, true);
  add('bigIdea', kit.bigIdea, true);
  add('skill', kit.skill);
  add('description', kit.description);
  (kit.programme ?? []).forEach((p, i) => (add(`programme.${i}.place`, p?.place), add(`programme.${i}.text`, p?.text)));
  const t = kit.teacher ?? {};
  add('teacher.goal', t.goal);
  add('teacher.materials', t.materials ?? []);
  (t.parts ?? []).forEach((p, i) => {
    add(`teacher.parts.${i}.title`, p?.title);
    (p?.steps ?? []).forEach((s, j) => {
      const at = `teacher.parts.${i}.steps.${j}`;
      add(`${at}.title`, s?.title);
      add(`${at}.do`, s?.do);
      add(`${at}.ask`, s?.ask ?? []);
      add(`${at}.listenFor`, s?.listenFor ?? []);
    });
  });
  add('teacher.levels.a', t.levels?.a);
  add('teacher.levels.b', t.levels?.b);
  add('teacher.watchFor', t.watchFor ?? []);
  (t.why ?? []).forEach((w, i) => add(`teacher.why.${i}.text`, w?.text));
  for (const level of ['a', 'b']) {
    const sheet = kit.pupil?.[level];
    if (!sheet) continue;
    add(`pupil.${level}.title`, sheet.title, true);
    (sheet.blocks ?? []).forEach((b, i) => {
      const at = `pupil.${level}.blocks.${i}`;
      add(`${at}.text`, b?.text, true);
      add(`${at}.prompt`, b?.prompt, true);
      (b?.options ?? []).forEach((o, j) => add(`${at}.options.${j}.label`, o?.label, true));
    });
  }
  if (kit.poster) {
    add('poster.headline', kit.poster.headline, true);
    add('poster.lines', kit.poster.lines ?? [], true);
  }
  if (kit.tracker) for (const f of ['title', 'unit', 'how']) add(`tracker.${f}`, kit.tracker[f], true);
  const fam = kit.family ?? {};
  for (const f of ['title', 'message', 'slip']) add(`family.${f}`, fam[f], true);
  add('family.together.title', fam.together?.title, true);
  add('family.together.steps', fam.together?.steps ?? [], true);
  add('family.choices', fam.choices ?? [], true);
  (kit.show ?? []).forEach((s, i) => (add(`show.${i}.title`, s?.title, true), add(`show.${i}.text`, s?.text, true)));
  return /** @type {[string, string, boolean][]} */ (out.filter(([, v]) => typeof v === 'string'));
}

/** Words on a pupil sheet: title, every block's text, prompt and options, and the statement of each fact. */
export function pupilWords(sheet, statementOf) {
  let n = countWords(sheet?.title);
  for (const b of sheet?.blocks ?? []) {
    n += countWords(b?.text) + countWords(b?.prompt);
    for (const o of b?.options ?? []) n += countWords(o?.label);
    if (b?.type === 'fact') n += countWords(statementOf(b.claim));
  }
  return n;
}

/** Words of the teacher steps: part titles, step titles, what to do, questions and expected answers. */
export function teacherStepWords(kit) {
  let n = 0;
  for (const p of kit.teacher?.parts ?? []) {
    n += countWords(p?.title);
    for (const s of p?.steps ?? []) n += [s?.title, s?.do, ...(s?.ask ?? []), ...(s?.listenFor ?? [])].reduce((sum, x) => sum + countWords(x), 0);
  }
  return n;
}

/** Claim ids a kit uses, with where: [where, id]. */
function claimRefs(kit) {
  /** @type {[string, unknown][]} */
  const refs = [];
  for (const level of ['a', 'b']) (kit.pupil?.[level]?.blocks ?? []).forEach((b, i) => b?.type === 'fact' && refs.push([`pupil.${level}.blocks.${i}.claim`, b.claim]));
  if (kit.poster?.claim) refs.push(['poster.claim', kit.poster.claim]);
  if (kit.family?.claim) refs.push(['family.claim', kit.family.claim]);
  (kit.teacher?.why ?? []).forEach((w, i) => w?.claim && refs.push([`teacher.why.${i}.claim`, w.claim]));
  return /** @type {[string, string][]} */ (refs.filter(([, id]) => typeof id === 'string'));
}

/** Pupil blocks as "id:type[:claim]" per level, to compare languages. */
const blockShape = (kit, level) => (kit?.pupil?.[level]?.blocks ?? []).map((b) => [b?.id, b?.type, b?.type === 'fact' ? b?.claim : ''].join(':')).join(' ');

// Check --------------------------------------------------------------------------------------------------------------

/**
 * @typedef {{ level: 'error' | 'warning', file: string, message: string }} Issue
 */

/**
 * Checks content/classroom, content/guidelines/classroom.yml and the review records under `root` (the repository).
 * Silent when there is neither a kit nor classroom.yml.
 * @param {string} root
 * @returns {Promise<Issue[]>}
 */
export async function checkClassroom(root) {
  /** @type {Issue[]} */
  const issues = [];
  const error = (file, message) => issues.push({ level: 'error', file, message });
  const warn = (file, message) => issues.push({ level: 'warning', file, message });
  const kitsDir = path.join(root, 'content', CLASSROOM_COLLECTION);
  const guidelineFile = path.join(root, CLASSROOM_GUIDELINE);

  const kits = existsSync(kitsDir) ? await loadKits(kitsDir, error) : new Map();
  const guideline = existsSync(guidelineFile) ? await loadYaml(guidelineFile, error) : undefined;
  if (!kits.size && guideline === undefined) return issues;

  // classroom.yml
  /** @type {Map<string, any>} */
  const claims = new Map();
  const helpNumbers = await loadHelpNumbers(path.join(root, CRISIS_GUIDELINE));
  if (guideline !== undefined) {
    const result = classroomGuidelineSchema.safeParse(guideline);
    if (!result.success) for (const i of result.error.issues) error(guidelineFile, `${i.path.join('.') || '(root)'}: ${i.message}`);
    for (const c of Array.isArray(guideline?.claims) ? guideline.claims : []) {
      if (typeof c?.id !== 'string') continue;
      if (claims.has(c.id)) error(guidelineFile, `claim id "${c.id}" is used twice`);
      claims.set(c.id, c);
    }
    checkGuidelineText(guideline, guidelineFile, helpNumbers, error);
  } else if (kits.size) {
    error(kitsDir, `${CLASSROOM_GUIDELINE} is missing (claims, the safeguarding box and the words to avoid come from it)`);
  }

  for (const [kitKey, byLocale] of kits) {
    const dir = path.join(kitsDir, kitKey);
    const source = byLocale.get(CLASSROOM_SOURCE_LOCALE);
    if (!source) error(dir, `index.${CLASSROOM_SOURCE_LOCALE}.yml is missing: a kit is written in French first`);
    const sourceHash = source ? classroomKitHash(source) : null;

    for (const [locale, kit] of byLocale) {
      const file = path.join(dir, `index.${locale}.yml`);
      const result = classroomKitSchema.safeParse(kit);
      if (!result.success) for (const i of result.error.issues) error(file, `${i.path.join('.') || '(root)'}: ${i.message}`);
      if (kit.translationKey !== kitKey) error(file, `translationKey "${kit.translationKey}" must equal the folder name "${kitKey}"`);

      // Languages
      const status = kit.translation?.status;
      if (locale === CLASSROOM_SOURCE_LOCALE) {
        if (status !== 'source') error(file, 'the French file must have translation.status: source');
      } else {
        if (status === 'source') error(file, `translation.status is "source" but the source is index.${CLASSROOM_SOURCE_LOCALE}.yml`);
        else if (!kit.translation?.sourceHash) error(file, `translation.sourceHash is missing (npm run classroom:hash -- ${kitKey} ${locale})`);
        else if (sourceHash && kit.translation.sourceHash !== sourceHash) {
          error(
            file,
            `translation is stale: the French file changed since (sourceHash ${kit.translation.sourceHash}, now ${sourceHash}; npm run classroom:hash -- ${kitKey} ${locale} once this file matches it)`,
          );
        }
        if (source) {
          if (kit.kind !== source.kind) error(file, `kind "${kit.kind}" differs from index.${CLASSROOM_SOURCE_LOCALE}.yml ("${source.kind}")`);
          for (const level of ['a', 'b']) {
            if (blockShape(kit, level) !== blockShape(source, level)) {
              error(file, `pupil.${level} blocks differ from index.${CLASSROOM_SOURCE_LOCALE}.yml: same ids, types and fact claims in the same order (${blockShape(source, level) || 'none'})`);
            }
          }
        }
      }

      // Claims
      const own = new Set(Array.isArray(kit.claims) ? kit.claims : []);
      const statementOf = (id) => claims.get(id)?.statement?.[locale];
      if (guideline !== undefined) {
        for (const id of own) {
          if (!claims.has(id)) error(file, `claims: unknown claim "${id}" (not in ${CLASSROOM_GUIDELINE})`);
          else if (!statementOf(id) || !claims.get(id)?.teacherNote?.[locale]) {
            error(file, `claim "${id}" has no statement and teacherNote in ${locale} (${CLASSROOM_GUIDELINE}): a claim counts in a language only with both`);
          }
        }
        for (const [where, id] of claimRefs(kit)) {
          if (!own.has(id)) error(file, `${where}: "${id}" is not in the kit’s claims`);
        }
        if (!guideline?.safeguarding?.[locale]) error(file, `classroom.yml has no safeguarding box in ${locale}`);
        if (!guideline?.avoid?.[locale]) error(file, `classroom.yml has no avoid list in ${locale}`);
      }

      // Word budgets
      for (const level of /** @type {const} */ (['a', 'b'])) {
        if (!kit.pupil?.[level]) continue;
        const n = pupilWords(kit.pupil[level], statementOf);
        if (n > PUPIL_WORDS[level]) error(file, `pupil.${level}: ${n} words, at most ${PUPIL_WORDS[level]} (fact statements count)`);
      }
      if (kit.kind === 'session') {
        const n = teacherStepWords(kit);
        if (n > SESSION_STEP_WORDS) error(file, `teacher.parts: the steps of a session have ${n} words, at most ${SESSION_STEP_WORDS} (one page)`);
      }

      // Text
      const avoid = Array.isArray(guideline?.avoid?.[locale]) ? guideline.avoid[locale].filter((w) => typeof w === 'string') : [];
      for (const [where, text, child] of kitTexts(kit)) {
        checkLine(file, where, text, locale, helpNumbers, error);
        if (!child) continue;
        const figure = findTimeFigure(text);
        if (figure) error(file, `${where}: "${figure}": a number with an hour or minute word; figures reach children and families only through a claim`);
        const avoided = findAvoided(text, avoid);
        if (avoided) error(file, `${where}: "${avoided}" is a word to avoid (classroom.yml avoid.${locale})`);
        if (/^pupil\./.test(where)) {
          const gap = findGap(text);
          if (gap) error(file, `${where}: fill-in-the-gap ("${gap}"): ask for a full sentence or a drawing`);
        }
      }
    }

    // Review record. A draft French file hides the kit in every language; a draft translation hides only itself.
    const published = source ? source.draft !== true : [...byLocale.values()].some((kit) => kit.draft !== true);
    if (published && !existsSync(path.join(root, CLASSROOM_REVIEWS_DIR, `${kitKey}.md`))) {
      error(dir, `no review record ${CLASSROOM_REVIEWS_DIR}/${kitKey}.md (every kit that is not a draft needs one: docs/classroom/standard.md)`);
    }
  }

  // Claim statements are read by children: no words to avoid in them.
  for (const [i, c] of (Array.isArray(guideline?.claims) ? guideline.claims : []).entries()) {
    for (const [locale, statement] of Object.entries(c?.statement ?? {})) {
      const avoided = findAvoided(statement, Array.isArray(guideline?.avoid?.[locale]) ? guideline.avoid[locale] : []);
      if (avoided) error(guidelineFile, `claims.${i}.statement.${locale}: "${avoided}" is a word to avoid (classroom.yml avoid.${locale})`);
    }
  }
  return issues;
}

/** Residue, typography, direction marks and phone numbers: every text line of a kit or of classroom.yml. */
function checkLine(file, where, text, locale, helpNumbers, error) {
  for (const hit of findPatterns(text, FORBIDDEN_PATTERNS)) error(file, `${where}: ${hit.message}`);
  for (const hit of findPatterns(text, SUSPICIOUS_PATTERNS)) error(file, `${where}: ${hit.message}`);
  if (BIDI_MARKS.test(text)) error(file, `${where}: manual direction mark (the app sets dir)`);
  for (const [re, message] of LOCALE_RULES[/** @type {keyof typeof LOCALE_RULES} */ (locale)] ?? []) {
    if (re.test(text)) error(file, `${where}: ${message}`);
  }
  const phone = findPhoneNumber(text, helpNumbers);
  if (phone?.help) error(file, `${where}: "${phone.match}" is a help-line number (${CRISIS_GUIDELINE}); help lines are never typed into classroom material`);
  else if (phone) error(file, `${where}: "${phone.match}" looks like a phone number; help lines are never typed into classroom material`);
}

/** The app's own rule for claims and the safeguarding box: 8 or more digits, with any separators, is a phone number. */
const APP_PHONE_RE = /\p{Nd}(?:[\s.\-/()]*\p{Nd}){7,}/u;

/** Text rules for classroom.yml (links are names and addresses: only phone numbers are checked there). */
function checkGuidelineText(g, file, helpNumbers, error) {
  const check = (where, text, locale) => {
    checkLine(file, where, text, locale, helpNumbers, error);
    const m = APP_PHONE_RE.exec(text);
    if (m && !findPhoneNumber(text, helpNumbers)) error(file, `${where}: "${m[0]}" has 8 or more digits in a row, which the app refuses as a phone number`);
  };
  for (const [i, c] of (Array.isArray(g?.claims) ? g.claims : []).entries()) {
    for (const field of ['statement', 'teacherNote']) {
      for (const [locale, text] of Object.entries(c?.[field] ?? {})) if (typeof text === 'string') check(`claims.${i}.${field}.${locale}`, text, locale);
    }
  }
  for (const [locale, lines] of Object.entries(g?.safeguarding ?? {})) {
    (Array.isArray(lines) ? lines : []).forEach((text, i) => typeof text === 'string' && check(`safeguarding.${locale}.${i}`, text, locale));
  }
  for (const [locale, links] of Object.entries(g?.links ?? {})) {
    (Array.isArray(links) ? links : []).forEach((l, i) => {
      for (const f of ['name', 'text']) {
        const phone = typeof l?.[f] === 'string' ? findPhoneNumber(l[f], helpNumbers) : null;
        if (phone) error(file, `links.${locale}.${i}.${f}: "${phone.match}" looks like a phone number`);
      }
    });
  }
}

/** @returns {Promise<Map<string, Map<string, any>>>} kit key → locale → parsed file */
async function loadKits(dir, error) {
  const kits = new Map();
  for (const dirent of await readdir(dir, { withFileTypes: true })) {
    if (dirent.name.startsWith('.')) continue;
    const full = path.join(dir, dirent.name);
    if (!dirent.isDirectory()) {
      error(full, `unexpected file; kits are content/${CLASSROOM_COLLECTION}/<key>/index.<locale>.yml`);
      continue;
    }
    if (!KEY_RE.test(dirent.name)) error(full, 'the kit key must be ASCII kebab-case (a-z, 0-9, -)');
    const byLocale = new Map();
    kits.set(dirent.name, byLocale);
    for (const f of await readdir(full, { withFileTypes: true })) {
      if (f.name.startsWith('.')) continue;
      const file = path.join(full, f.name);
      const m = /^index\.([a-z]{2})\.yml$/.exec(f.name);
      if (!f.isFile() || !m || !LOCALES.includes(/** @type {any} */ (m[1]))) {
        error(file, `unexpected file; expected index.<${LOCALES.join('|')}>.yml`);
        continue;
      }
      const data = await loadYaml(file, error);
      if (data && typeof data === 'object' && !Array.isArray(data)) byLocale.set(m[1], data);
      else if (data !== undefined) error(file, 'must be a YAML mapping');
    }
  }
  return kits;
}

/** @returns {Promise<any>} undefined when the file is not valid YAML (an error is reported) */
async function loadYaml(file, error) {
  try {
    return yaml.load(await readFile(file, 'utf8'), { schema: yaml.CORE_SCHEMA }) ?? null;
  } catch (e) {
    error(file, `invalid YAML: ${/** @type {Error} */ (e).message.split('\n')[0]}`);
    return undefined;
  }
}

/** Digits of every phone, sms and emergency number in crisis-resources.yml with 3 digits or more. */
async function loadHelpNumbers(file) {
  const numbers = new Set();
  if (!existsSync(file)) return numbers;
  let data;
  try {
    data = yaml.load(await readFile(file, 'utf8'), { schema: yaml.CORE_SCHEMA });
  } catch {
    return numbers; // reported by the crisis-resources check
  }
  const walk = (v, k) => {
    if (Array.isArray(v)) v.forEach((x) => walk(x, k));
    else if (v && typeof v === 'object') for (const [kk, vv] of Object.entries(v)) walk(vv, kk);
    else if (['phone', 'sms', 'number'].includes(k) && (typeof v === 'string' || typeof v === 'number')) {
      const digits = String(v).replace(/\D/g, '');
      if (digits.length >= 3) numbers.add(digits);
    }
  };
  walk(data, '');
  return numbers;
}
