// Classroom kits for primary teachers (ages 6 to 12): content/classroom/<key>/index.<locale>.yml, checked against the
// claims list content/guidelines/classroom.yml. Field reference: docs/classroom/format.md. Rules for writers and
// checkers: docs/classroom/standard.md. Run by content:check.
import { existsSync, statSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import yaml from 'js-yaml';
import { z } from 'zod';
import { ASSET_PAGES, DATE_RE, HTTPS_URL_RE, KEY_RE, LOCALES } from './config.mjs';
import { bodyHash } from './hash.mjs';
import { FORBIDDEN_PATTERNS, SUSPICIOUS_PATTERNS, findPatterns } from './patterns.mjs';
import { ICON_KEYS, LOCALE_RULES, plainLine as line } from './pocket-aids.mjs';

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

/**
 * Printables a family sheet may name in `family.related`: the /print/<slug> and /printables/<slug> pages of ASSET_PAGES
 * (scripts/lib/config.mjs). A new printable is added there first.
 */
export const PRINTABLE_SLUGS = [...new Set(ASSET_PAGES.filter((p) => /^\/print(?:ables)?\//.test(p)).map((p) => /** @type {string} */ (p.split('/').at(-1))))];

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
    read: z.array(key).max(2).optional().describe('Claim ids whose statement the teacher reads aloud, word for word (not counted in the teacher words)'),
    board: line(120).optional().describe('What the teacher writes on the board (pupils read it)'),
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
    kind: z.enum(KINDS).describe('Decides the parts (Kinds and parts); same in every language'),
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
      .object({ headline: line(80), lines: z.array(line(120)).max(3).optional(), writeIn: int(0, 6).optional().describe('Blank lines for the class goal'), claim: key.optional() })
      .strict()
      .optional(),
    tracker: z
      .object({
        title: line(50),
        unit: line(40),
        how: line(160),
        days: int(5, 10).refine((d) => TRACKER_DAYS.includes(d), 'must be 5, 7 or 10').describe('5, 7 or 10; 10 for a challenge'),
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
        choices: z.array(line(120)).min(2).max(3).optional().describe('Challenge only: the family options'),
        slip: line(160).optional().describe('Return-slip sentence; never asks for hours, devices or rules'),
        related: key.optional().describe('Slug of a printable: a /print/ or /printables/ page in ASSET_PAGES (scripts/lib/config.mjs)'),
      })
      .strict(),
    show: z
      .array(z.object({ title: line(60), text: line(240), claim: key.optional() }).strict())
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
    } else if (kit.family.choices) add(['family', 'choices'], 'only a challenge family sheet has choices');
    if (kit.family.related && !PRINTABLE_SLUGS.includes(kit.family.related)) {
      add(['family', 'related'], `"${kit.family.related}" is not a known printable (a /print/ or /printables/ page in ASSET_PAGES, scripts/lib/config.mjs)`);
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
      'tracker of 10 days, family with 2 or 3 choices (only a challenge has choices); meeting = 1 part, family; no pupil, ' +
      'poster or tracker. family.related is a /print/ or /printables/ slug of ASSET_PAGES. ' +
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

/** A word or phrase to avoid: plain text; a trailing * makes it match every longer word it starts. */
const avoidEntry = z
  .string()
  .min(1)
  .max(60)
  .regex(/^\S(?:.*\S)?$/, 'must be one line without leading or trailing spaces')
  .regex(/^[^<>*_`[\]{}\\|#]*\*?$/, 'must be plain text; a * goes only at the end (it matches every longer word)');

export const classroomGuidelineSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.literal('classroom'),
    lastVerified: isoDate.optional(),
    reviewEvery: line(40).optional(),
    status: line(40).optional(),
    claims: z.array(classroomClaimSchema).min(1).max(80),
    safeguarding: perLocale(z.array(line(400)).min(1).max(4)).describe('The box on every teacher sheet, 1 to 4 paragraphs: no phone number'),
    avoid: perLocale(z.array(avoidEntry).min(1).max(100)).describe(
      'Words refused in pupil, poster, tracker, board and family text: the whole word and its regular forms; end an entry with * to refuse every longer word it starts',
    ),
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

/** Arabic-Indic and Persian digits as Latin ones. */
const latinDigits = (text) => text.replace(/[٠-٩۰-۹]/g, (d) => String((d.charCodeAt(0) - 0x0660) % 0x90));

const FORMAT_NAMES = {
  '00AD': 'soft hyphen',
  '061C': 'Arabic letter mark',
  '200B': 'zero-width space',
  '200C': 'zero-width non-joiner',
  '200D': 'zero-width joiner',
  '200E': 'left-to-right mark',
  '200F': 'right-to-left mark',
  '2060': 'word joiner',
  FEFF: 'byte order mark',
  '115F': 'Hangul filler',
  '1160': 'Hangul filler',
  '3164': 'Hangul filler',
  FFA0: 'Hangul filler',
  '2800': 'blank Braille pattern',
};
/** Format characters (Cf) and letters or symbols that print as a blank. */
const INVISIBLE_RE = /[\p{Cf}\u115F\u1160\u3164\uFFA0\u2800]/gu;

/**
 * The first invisible format character (Unicode category Cf: zero-width space, soft hyphen, word joiner, byte order
 * mark, direction controls…) or blank-looking letter (Hangul fillers, blank Braille), or null. ZWNJ is part of Persian spelling, so it is allowed in `fa` only.
 * @returns {string | null} "U+200B (zero-width space)"
 */
export function findFormatChar(text, locale) {
  for (const [c] of String(text ?? '').matchAll(INVISIBLE_RE)) {
    if (c === '‌' && locale === 'fa') continue;
    const code = /** @type {number} */ (c.codePointAt(0)).toString(16).toUpperCase().padStart(4, '0');
    return `U+${code} (${FORMAT_NAMES[/** @type {keyof typeof FORMAT_NAMES} */ (code)] ?? 'invisible format or direction control'})`;
  }
  return null;
}

/** The text with every format character removed, and with each read as a space (ZWNJ included): a match in either counts. */
const variants = (text) => {
  const t = String(text ?? '');
  return [...new Set([t.replace(INVISIBLE_RE, ''), t.replace(INVISIBLE_RE, ' ')])];
};

/**
 * The first word that mixes Latin letters with Cyrillic or Greek ones ("аddiction" with a Cyrillic а), or null.
 * Such a word looks normal and hides from every word check.
 */
export function findMixedScript(text) {
  for (const [word] of String(text ?? '').matchAll(/[\p{L}\p{M}]+/gu)) {
    if (/\p{Script=Latin}/u.test(word) && /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(word)) return word;
  }
  return null;
}

/**
 * Letters as the checks compare them: NFKC (full-width digits, ligatures, no-break spaces), Latin digits, no tatweel,
 * no accents and no tashkeel (so أ إ آ are ا), the Persian forms of yeh and kaf. Case is kept (regex sources go through it).
 */
const foldLetters = (t) =>
  latinDigits(String(t).normalize('NFKC'))
    .replace(/ـ/g, '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ە/g, 'ه')
    .normalize('NFC');
const fold = (t) => foldLetters(t).toLowerCase();
const escapeRe = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Words as one regex alternation, folded, longest first. */
const alternation = (list) => [...new Set(list.map(fold))].sort((a, b) => b.length - a.length).map(escapeRe).join('|');

/** Between a number and its unit: spaces, ZWNJ and every hyphen or dash (two-hour, 2‑h). */
const SPACE = '[\\s\\u00A0\\u202F\\u200C\\u2010-\\u2015-]';
/** At most one word between a number and its unit: "deux bonnes heures", "two whole hours", "۲ تا ساعت". */
const ONE_WORD = `(?:${SPACE}+\\p{L}+)?`;
const NOT_LETTER_BEFORE = '(?<![\\p{L}\\p{N}])';
/** After an hour or minute word: no letter (a digit may follow, as in 20h30). */
const NOT_LETTER_AFTER = '(?!\\p{L})';
/** Hour and minute words in the six languages (es and pt share horas, hora, minutos, minuto) (digits may be followed directly by h or min: 20h30, 45min). */
const TIME_UNITS = alternation([
  'hours', 'hour', 'hrs', 'hr', 'minutes', 'minute', 'mins', 'min', 'h', 'mn',
  'heures', 'heure',
  'horas', 'hora', 'minutos', 'minuto',
  'ساعة', 'ساعه', 'ساعات', 'ساعتين', 'ساعتان', 'دقيقة', 'دقائق', 'دقيقتين', 'دقيقتان',
  'ساعت', 'ساعته', 'دقیقه',
]);
/** Number words that come before an hour or minute word (a compound such as dix-sept ends in one of them). */
const NUMBER_WORDS = alternation([
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'thirty', 'forty', 'forty-five', 'fifty', 'sixty', 'ninety', 'half', 'an', 'couple of',
  'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'demi', 'demie', 'une',
  'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'media', 'medio', 'una',
  'um', 'dois', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'catorze', 'quatorze', 'quinze', 'dezesseis', 'dezasseis', 'dezessete', 'dezassete', 'dezoito', 'dezenove', 'dezanove', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'meia', 'meio', 'uma',
  'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه', 'ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'هیجده', 'نوزده', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'نود', 'نیم', 'ربع',
]);
const AR_NUMBER_WORDS = alternation([
  'اثنتين', 'اثنين', 'اثنتان', 'اثنان', 'ثلاث', 'ثلاثة', 'أربع', 'أربعة', 'خمس', 'خمسة', 'ست', 'ستة', 'سبع', 'سبعة', 'ثماني', 'ثمان', 'ثمانية', 'تسع', 'تسعة', 'عشر', 'عشرة',
  'عشرين', 'عشرون', 'ثلاثين', 'ثلاثون', 'أربعين', 'أربعون', 'خمسين', 'خمسون', 'ستين', 'ستون', 'تسعين', 'تسعون', 'نصف', 'ربع',
]);
/** Arabic words carry و ف ب ل ك ال as prefixes: وساعتين, بثلاث. */
const AR_PREFIX = foldLetters('(?:[وف]?(?:[بلك]|ال|لل|[بك]ال)?)');
/** "une minute", "a minute", "una minuta": the article alone counts only before an hour word. */
const ARTICLE_ONLY = /^(?:an|une|una|um|uma)$/;
const TIME_FIGURE_RES = [
  new RegExp(`${NOT_LETTER_BEFORE}\\d+(?:[.,]\\d+)?${ONE_WORD}${SPACE}*(?:${TIME_UNITS})${NOT_LETTER_AFTER}`, 'gu'),
  new RegExp(`${NOT_LETTER_BEFORE}(?:${NUMBER_WORDS})${ONE_WORD}${SPACE}+(?:${TIME_UNITS})${NOT_LETTER_AFTER}`, 'gu'),
  new RegExp(`${NOT_LETTER_BEFORE}${AR_PREFIX}(?:${AR_NUMBER_WORDS})${ONE_WORD}${SPACE}+(?:${TIME_UNITS})${NOT_LETTER_AFTER}`, 'gu'),
  // Arabic: a dual is a number by itself; "one hour" puts the number after the noun.
  new RegExp(`${NOT_LETTER_BEFORE}${AR_PREFIX}(?:${alternation(['ساعتين', 'ساعتان', 'دقيقتين', 'دقيقتان'])}|(?:${alternation(['ساعة', 'دقيقة'])})\\s+${fold('واحدة')})${NOT_LETTER_AFTER}`, 'gu'),
  // Quarters: un quart d'heure, un cuarto de hora, a quarter of an hour.
  new RegExp(`${NOT_LETTER_BEFORE}(?:quarts?\\s+d['’ʼ]\\s*heures?|cuartos?\\s+de\\s+hora|quartos?\\s+de\\s+hora|quarter(?:\\s+of\\s+an|\\s+an|\\s*-)?\\s*hours?)${NOT_LETTER_AFTER}`, 'gu'),
];
/**
 * Persian "یک ساعت" is also "a clock": "یک ساعت روی دیوار بکش" (draw a clock on the wall) is not a duration. A verb that
 * draws or makes, within the next four words of the same clause, marks the clock; "یک ساعت بازی کن" stays a duration.
 */
const FA_CLOCK_VERBS = new Set(['بکش', 'بکشید', 'بکشیم', 'بساز', 'بسازید', 'بسازیم'].map(fold));
const faClock = (rest) => tokens(rest.split(/[.،,!?؟;:]/)[0]).slice(0, 4).some((w) => FA_CLOCK_VERBS.has(w));

/**
 * A number followed by an hour or minute word ("9 heures", "two hours", "۹ ساعت", "20h30", "ساعتين"), or null.
 * Figures reach pupil, poster, tracker and family text only through a claim.
 * @returns {string | null} the words found, as compared (lower case, no accents)
 */
export function findTimeFigure(text) {
  for (const v of variants(text)) {
    const t = fold(v);
    for (const re of TIME_FIGURE_RES) {
      re.lastIndex = 0;
      for (let m = re.exec(t); m; m = re.exec(t)) {
        const words = m[0].split(/[\s\u200C\u2010-\u2015-]+/);
        const [first] = words;
        const unit = /** @type {string} */ (words.at(-1));
        if (ARTICLE_ONLY.test(first) && !/^(?:hour|heure|hora)$/.test(unit)) continue;
        if (words.length > 2 && /^\d/.test(first) && unit === 'h') continue; // "2 fois h" is not 2 hours
        if (first === 'یک' && unit === 'ساعت' && faClock(t.slice(m.index + m[0].length))) continue;
        return m[0];
      }
    }
  }
  return null;
}

/** Questions that ask for hours or a clock time: always refused. */
const HOURS_QUESTION_RE = new RegExp(
  `${NOT_LETTER_BEFORE}(?:${[
    'how\\s+many\\s+hours?',
    'what\\s+time',
    "combien\\s+(?:d['’ʼ]\\s*|de\\s+)heures?",
    'quelle\\s+heure',
    'cuant[oa]s?\\s+horas?',
    'que\\s+hora',
    'quant[oa]s?\\s+horas?',
    'que\\s+horas',
    foldLetters('كم\\s+(?:من\\s+)?(?:ال)?(?:ساعة|ساعات)'),
    foldLetters('(?:أي|اي)\\s+ساعة'),
    foldLetters('چند\\s+(?:تا\\s+)?ساعت'),
    foldLetters('ساعت\\s+چند'),
    foldLetters('چه\\s+ساعتی'),
  ].join('|')})${NOT_LETTER_AFTER}`,
  'u',
);
/** Questions that ask for an amount of time or minutes: refused when the same sentence is about screens, devices or sleep. */
const AMOUNT_QUESTION_RE = new RegExp(
  `${NOT_LETTER_BEFORE}(?:${[
    'how\\s+(?:many|much)\\s+(?:\\p{L}+\\s+)?(?:minutes?|mins?|time)',
    'how\\s+long',
    "combien\\s+(?:d['’ʼ]\\s*|de\\s+)(?:minutes?|temps)",
    'cuant[oa]s?\\s+(?:minutos?|tiempo)',
    'quant[oa]s?\\s+(?:minutos?|tempo)',
    foldLetters('كم\\s+(?:من\\s+)?(?:ال)?(?:دقيقة|دقائق|وقت)'),
    foldLetters('چند\\s+(?:تا\\s+)?دقیقه'),
    foldLetters('چقدر\\s+(?:وقت|زمان)'),
    foldLetters('چه\\s+مدت'),
  ].join('|')})${NOT_LETTER_AFTER}`,
  'u',
);
/** Words about screens, devices, sleep or bedtime, per language (* = and longer words); Arabic-script stems match inside a word. */
const SCREEN_OR_SLEEP = [
  // en
  'screen*', 'phone*', 'smartphone*', 'tablet*', 'tv', 'tvs', 'television*', 'computer*', 'console*', 'device*', 'video*', 'internet', 'online', 'sleep*', 'slept', 'bed', 'beds', 'bedtime*', 'bedroom*',
  // fr
  'écran*', 'téléphone*', 'portable*', 'tablette*', 'télé', 'télés', 'télévision*', 'ordinateur*', 'vidéo*', 'dormir', 'dors', 'dort', 'dorment', 'dormez', 'sommeil*', 'couche', 'couches', 'coucher', 'couchez', 'lit', 'lits',
  // es
  'pantalla*', 'móvil*', 'celular*', 'teléfono*', 'tableta*', 'tele', 'televisión*', 'ordenador*', 'computadora*', 'consola*', 'videojuego*', 'dorm*', 'duerm*', 'sueño*', 'cama*', 'acuest*',
  // pt (shared with es or en: celular*, tablet*, tv, video*, console*, internet, online, dorm*, cama*)
  'tela*', 'telefone*', 'televisão', 'televisor*', 'tevê', 'computador*', 'videogame*', 'aplicativo*', 'durm*', 'sono', 'deit*',
  // ar
  'شاش', 'هاتف', 'جوال', 'تلفاز', 'تلفزيون', 'لوحي', 'حاسوب', 'كمبيوتر', 'فيديو', 'نوم', 'تنام', 'ينام', 'سرير',
  // fa
  'صفحه', 'گوشی', 'موبایل', 'تلفن', 'تبلت', 'تلویزیون', 'کامپیوتر', 'رایانه', 'خواب', 'تخت',
].map((w) => [fold(w.replace(/\*$/, '')), w.endsWith('*')]);
const aboutScreensOrSleep = (sentence) =>
  tokens(sentence).some((t) => SCREEN_OR_SLEEP.some(([w, star]) => (/\p{Script=Arabic}/u.test(w) ? t.includes(w) : star ? t.startsWith(w) : t === w)));

/**
 * A question that asks a child or a family for hours or a clock time ("Combien d’heures…", "How many hours…",
 * "What time…"), or for an amount of time in a sentence about screens, devices or sleep ("How much screen time…",
 * "Combien de temps passes-tu sur les écrans ?"), or null. "How long can you stand like a tree?" passes.
 */
export function findHoursQuestion(text) {
  for (const v of variants(text)) {
    for (const sentence of fold(v).split(/[.!?؟;…\n]+/)) {
      const hours = HOURS_QUESTION_RE.exec(sentence);
      if (hours) return hours[0];
      const amount = AMOUNT_QUESTION_RE.exec(sentence);
      if (amount && aboutScreensOrSleep(sentence)) return amount[0];
    }
  }
  return null;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_RANGE_RE = /^(?:19|20)\d\d\s*[-‐-―]\s*(?:19|20)?\d\d$/;
const DMY_RE = /^\d{1,2}\s*[./-]\s*\d{1,2}\s*[./-]\s*(?:19|20)\d\d$/;
const isDateLike = (raw) => ISO_DATE_RE.test(raw) || YEAR_RANGE_RE.test(raw) || DMY_RE.test(raw) || raw.split(/\D+/).every((g) => /^(?:19|20)\d\d$/.test(g));
/** Digit groups and the separators between them; child text also joins groups with commas, and up to three separators. */
const NUMBER_RE = /(?<!\d)\+?\d+(?:[\s.\-/()‐-―−]{1,2}\d+)*(?!\d)/g;
const CHILD_NUMBER_RE = /(?<!\d)\+?\d+(?:[\s.,\-/()‐-―−]{1,3}\d+)*(?!\d)/g;
/** Words that link a call word to its number: le, au, the, ال, به… */
const CALL_LINKS = alternation(['le', 'la', 'au', 'el', 'al', 'the', 'to', 'on', 'number', 'numéro', 'número', 'ao', 'ال', 'به', 'با', 'ب', 'بال', 'على', 'رقم', 'الرقم', 'بالرقم', 'شماره']);
const CALL_VERBS = `appel\\p{L}*|compos\\p{L}*|telephon\\p{L}*|call\\p{L}*|dial\\p{L}*|phone|llam\\p{L}*|marca|marque|marcar|ligu\\p{L}*|ligar|ligou|ligando|telefon\\p{L}*|disqu\\p{L}*|disca\\p{L}*|${foldLetters('اتصل')}\\p{L}*|${alternation(['تماس', 'زنگ'])}`;
/** Portuguese words that link a call word to its number ("ligue para o 188"); too common to count as a link on their own. */
const CALL_ONLY_LINKS = alternation(['o', 'para', 'pelo']);
/** A call word just before the number: "appelez le", "call", "llama al", "ligue para o", "اتصل بالرقم", "تماس با". */
const CALL_BEFORE_RE = new RegExp(`(?<!\\p{L})(?:${CALL_VERBS})(?:[\\s:]*(?:${CALL_LINKS}|${CALL_ONLY_LINKS}))*[\\s:]*$`, 'u');
/** In child text: a call word, then at most two words, then the number ("Appelle vite le 15", "زنگ بزن به ۱۱۵"). */
const CALL_NEAR_RE = new RegExp(`(?<!\\p{L})(?:${CALL_VERBS})(?:[\\s:,]+[\\p{L}\\p{M}'’]+){0,2}[\\s:]*$`, 'u');
/** A link word just before the number ("le 119", "au 3018"): a help number there is never a count. */
const LINK_BEFORE_RE = new RegExp(`(?<!\\p{L})(?:${CALL_LINKS})[\\s:]*$`, 'u');
/** A dial phrase after the number (Persian "۱۲۳ را بگیر"). */
const CALL_AFTER_RE = new RegExp(`^\\s*(?:${fold('را')}\\s+)?(?:${fold('بگیر')}\\p{L}*|${fold('زنگ')}\\s+${fold('بزن')}\\p{L}*|${fold('تماس')}\\s+${fold('بگیر')}\\p{L}*)`, 'u');

/**
 * A digit run that looks like a phone number, a number from crisis-resources.yml, or a number given after a call
 * word, or null. In teacher text a 3-digit help number followed by a word is a count ("117 études"), unless a call or
 * link word comes before it; in child and family text (`child`) there is no such exemption, commas and other
 * separators join digit groups, and any 7 digits are a phone number. Dates, years and year ranges are not phone numbers.
 * @param {string} text @param {Set<string>} helpNumbers digits of the numbers in crisis-resources.yml
 * @param {{ child?: boolean }} [opts]
 * @returns {{ match: string, help: boolean } | null}
 */
export function findPhoneNumber(text, helpNumbers, { child = false } = {}) {
  for (const v of variants(text)) {
    const t = fold(v);
    for (const m of t.matchAll(child ? CHILD_NUMBER_RE : NUMBER_RE)) {
      const raw = m[0];
      if (isDateLike(raw)) continue;
      const digits = raw.replace(/\D/g, '');
      const before = t.slice(0, m.index);
      const after = t.slice(/** @type {number} */ (m.index) + raw.length);
      const wordAfter = /^\s*\p{L}/u.test(after);
      const callBefore = CALL_BEFORE_RE.test(before);
      const called = callBefore || CALL_AFTER_RE.test(after);
      // Child text: a call word within two words before a number of 2 to 6 digits ("Appelle le 15 tout de suite").
      if (child && digits.length >= 2 && digits.length <= 6 && (CALL_NEAR_RE.test(before) || CALL_AFTER_RE.test(after))) return { match: raw, help: helpNumbers.has(digits) };
      // Single digits in a row ("1, 2, 3, soleil") are a count, unless there are 7 or more or a call word is near.
      const groups = raw.replace(/^\+/, '').split(/\D+/);
      if (groups.length > 1 && groups.every((g) => g.length === 1) && !called) {
        if (digits.length >= 7) return { match: raw, help: false };
        continue;
      }
      if (helpNumbers.has(digits)) {
        if (digits.length >= 3) {
          const count = !child && digits.length === 3 && wordAfter && !called && !LINK_BEFORE_RE.test(before);
          if (!count) return { match: raw, help: true };
        } else if (called) return { match: raw, help: true };
      }
      // After a call word: any number of 3 digits or more; 2 digits only when no word follows ("appelez 12 élèves").
      if (called && (digits.length >= 3 || (digits.length === 2 && (!wordAfter || !callBefore)))) return { match: raw, help: false };
      const plus = raw.startsWith('+') && digits.length >= 5;
      if (child ? digits.length >= 7 || plus : raw.replace(/^\+/, '').split(/\D+/).filter((g) => g.length === 1).length <= 1 && (digits.length >= 7 || plus)) {
        return { match: raw, help: false };
      }
    }
  }
  return null;
}

const GAP_LINE = '[_\\u2017\\uFF3F\\uFE4D-\\uFE4F]';
const GAP_RE = new RegExp(`${GAP_LINE}{2,}|${GAP_LINE}(?:\\s${GAP_LINE}){2,}|(?:[.\\u2026]\\s){3,}[.\\u2026]`, 'u');
const DOT_WEIGHT = { '…': 3, '‥': 2 };

/** A gap to fill in (___, ‗‗‗, ＿＿＿, _ _ _, ....., ……, …...), or null. Pupil sheets ask for full sentences or drawings. */
export function findGap(text) {
  for (const v of variants(text)) {
    const m = GAP_RE.exec(v);
    if (m) return m[0];
    for (const [run] of v.matchAll(/[.․‥…．]+/g)) {
      if ([...run].reduce((n, c) => n + (DOT_WEIGHT[/** @type {keyof typeof DOT_WEIGHT} */ (c)] ?? 1), 0) >= 4) return run;
    }
  }
  return null;
}

/** Regular endings per language: an avoid entry also refuses these forms of itself. */
const SUFFIXES = {
  fr: ['s', 'x', 'e', 'es'],
  en: ['s', 'es', 'd', 'ed', 'ing', 'er', 'ers'],
  es: ['s', 'es'],
  pt: ['s', 'es'],
  ar: ['ات', 'ين', 'ون', 'ان', 'ة', 'ه', 'ها', 'هم', 'ي'].map(fold),
  fa: ['ها', 'های', 'هایی', 'ی', 'ان', 'ای'].map(fold),
};
/** Arabic prefixes: a conjunction (و ف), then a preposition (ب ل ك), then the article; ل with the article is لل. */
const AR_PREFIXES = (() => {
  const out = new Set();
  for (const c of ['', 'و', 'ف']) {
    for (const p of ['', 'ب', 'ل', 'ك']) for (const a of ['', 'ال']) out.add(fold(c + p + a));
    out.add(fold(`${c}لل`));
  }
  out.delete('');
  return [...out].sort((a, b) => b.length - a.length);
})();
const tokens = (text) => [...String(text).matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map((m) => m[0]);

/** One word of the text against one word of an entry (folded); `star` on the last word of an entry that ends in *. */
function sameWord(word, entry, locale, { first, last, star }) {
  const bases = [word];
  if (first && locale === 'ar') for (const p of AR_PREFIXES) if (word.startsWith(p) && word.length > p.length + 1) bases.push(word.slice(p.length));
  return bases.some((b) => {
    if (star && last) return b.startsWith(entry);
    if (b === entry) return true;
    if (!last) return false;
    if ((SUFFIXES[/** @type {keyof typeof SUFFIXES} */ (locale)] ?? []).some((s) => b === entry + s)) return true;
    if ((locale === 'es' || locale === 'pt') && /[oa]$/.test(entry)) return ['o', 'os', 'a', 'as'].some((s) => b === entry.slice(0, -1) + s);
    return false;
  });
}

/**
 * The first entry of `words` found in the text, or null. An entry matches a whole word and its regular forms
 * (plural, feminine, verb endings; after an elision such as l’addiction), whatever the case and accents; in Arabic
 * also after the prefixes و ف ب ل ك ال, without tashkeel or tatweel. An entry that ends in * matches every word it
 * starts ("addict*": addiction, addictive). An entry of several words matches them in a row.
 * @returns {string | null} the words of the text that matched
 */
export function findAvoided(text, words, locale) {
  for (const v of variants(text)) {
    const original = tokens(v.normalize('NFKC'));
    const folded = original.map(fold);
    for (const w of words) {
      if (typeof w !== 'string') continue;
      const star = w.trim().endsWith('*');
      let parts = tokens(fold(w.trim().replace(/\*$/, '')));
      if (locale === 'ar' && parts.length && parts[0].startsWith('ال') && parts[0].length > 4) parts = [parts[0].slice(2), ...parts.slice(1)];
      if (!parts.length) continue;
      for (let i = 0; i + parts.length <= folded.length; i++) {
        if (parts.every((e, j) => sameWord(folded[i + j], e, locale, { first: j === 0, last: j === parts.length - 1, star }))) return original.slice(i, i + parts.length).join(' ');
      }
    }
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
 * Children and families read the pupil sheets, poster, tracker, board lines, family sheet, pages to show, title and big idea.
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
      add(`${at}.board`, s?.board, true);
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

/** Words of the teacher steps: step titles, what to do, board lines, questions and expected answers (claims read aloud are not counted). */
export function teacherStepWords(kit) {
  let n = 0;
  for (const p of kit.teacher?.parts ?? []) {
    n += countWords(p?.title);
    for (const s of p?.steps ?? []) n += [s?.title, s?.do, s?.board, ...(s?.ask ?? []), ...(s?.listenFor ?? [])].reduce((sum, x) => sum + countWords(x), 0);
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
  (kit.show ?? []).forEach((s, i) => s?.claim && refs.push([`show.${i}.claim`, s.claim]));
  (kit.teacher?.parts ?? []).forEach((p, i) =>
    (p?.steps ?? []).forEach((s, j) => (Array.isArray(s?.read) ? s.read : []).forEach((id, k) => refs.push([`teacher.parts.${i}.steps.${j}.read.${k}`, id]))),
  );
  return /** @type {[string, string][]} */ (refs.filter(([, id]) => typeof id === 'string'));
}

/** Claim ids that must be the same in every language: [where, value as text]. */
const sameAsSource = (kit) => [
  ['claims', [...(Array.isArray(kit.claims) ? kit.claims : [])].sort().join(', ')],
  ['poster.claim', kit.poster?.claim ?? 'none'],
  ['family.claim', kit.family?.claim ?? 'none'],
  ['teacher.why claims', (kit.teacher?.why ?? []).map((w) => w?.claim).filter(Boolean).join(', ') || 'none'],
  ['show claims', (kit.show ?? []).map((w) => w?.claim).filter(Boolean).join(', ') || 'none'],
  [
    'teacher read claims',
    (kit.teacher?.parts ?? []).flatMap((p, i) => (p?.steps ?? []).map((s, j) => (s?.read?.length ? `step ${i + 1}.${j + 1}: ${s.read.join(' ')}` : ''))).filter(Boolean).join(', ') || 'none',
  ],
];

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
          if (kit.status !== source.status) error(file, `status "${kit.status}" differs from index.${CLASSROOM_SOURCE_LOCALE}.yml ("${source.status}")`);
          if ((kit.tracker || source.tracker) && kit.tracker?.days !== source.tracker?.days) {
            error(file, `tracker.days ${kit.tracker?.days ?? 'none'} differs from index.${CLASSROOM_SOURCE_LOCALE}.yml (${source.tracker?.days ?? 'none'})`);
          }
          const own = sameAsSource(kit);
          for (const [i, [where, value]] of sameAsSource(source).entries()) {
            const plural = / claims$|^claims$/.test(where);
            if (own[i][1] !== value) error(file, `${where} ${plural ? 'differ' : 'differs'} from index.${CLASSROOM_SOURCE_LOCALE}.yml (${value})`);
          }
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
      eachString(kit, '', (where, text) => {
        const invisible = findFormatChar(text, locale);
        if (invisible) error(file, `${where}: invisible character ${invisible}; delete it`);
        const mixed = findMixedScript(text);
        if (mixed) error(file, `${where}: "${mixed}" mixes Latin with Cyrillic or Greek letters; retype it`);
      });
      const avoid = Array.isArray(guideline?.avoid?.[locale]) ? guideline.avoid[locale].filter((w) => typeof w === 'string') : [];
      for (const [where, text, child] of kitTexts(kit)) {
        checkLine(file, where, text, locale, helpNumbers, error, child);
        if (child || /\.ask\.\d+$/.test(where)) {
          const question = findHoursQuestion(text);
          if (question) error(file, `${where}: "${question}": kits never ask children or families for hours or minutes (docs/classroom/standard.md)`);
        }
        if (!child) continue;
        const figure = findTimeFigure(text);
        if (figure) error(file, `${where}: "${figure}": a number with an hour or minute word; figures reach children and families only through a claim`);
        const avoided = findAvoided(text, avoid, locale);
        if (avoided) error(file, `${where}: "${avoided}" is a word to avoid (classroom.yml avoid.${locale})`);
        if (/^pupil\./.test(where)) {
          const gap = findGap(text);
          if (gap) error(file, `${where}: fill-in-the-gap ("${gap}"): ask for a full sentence or a drawing`);
        }
      }
    }

    // Review record. A draft French file hides the kit in every language; a draft translation hides only itself.
    // It must hold a passing Sources row and a passing Safety row for the French text as it is now.
    const published = source ? source.draft !== true : [...byLocale.values()].some((kit) => kit.draft !== true);
    const record = path.join(root, CLASSROOM_REVIEWS_DIR, `${kitKey}.md`);
    const recordRel = `${CLASSROOM_REVIEWS_DIR}/${kitKey}.md`;
    if (published && !existsSync(record)) {
      error(dir, `no review record ${recordRel} (every kit that is not a draft needs one: docs/classroom/standard.md)`);
    } else if (published && !statSync(record).isFile()) {
      error(dir, `the review record ${recordRel} is not a file`);
    } else if (published && sourceHash) {
      const rows = verdictRows(await readFile(record, 'utf8'));
      for (const check of REQUIRED_VERDICTS) {
        if (!rows.some((r) => r.check === check.toLowerCase() && r.verdict === 'pass' && r.text.includes(sourceHash))) {
          error(record, `no passing ${check} row for the current French text (Text \`${sourceHash}\`; npm run classroom:hash -- ${kitKey}): see docs/classroom/standard.md, Review record`);
        }
      }
    }
  }

  // Claim statements are read by children: no words to avoid in them.
  for (const [i, c] of (Array.isArray(guideline?.claims) ? guideline.claims : []).entries()) {
    for (const [locale, statement] of Object.entries(c?.statement ?? {})) {
      const avoided = findAvoided(statement, Array.isArray(guideline?.avoid?.[locale]) ? guideline.avoid[locale] : [], locale);
      if (avoided) error(guidelineFile, `claims.${i}.statement.${locale}: "${avoided}" is a word to avoid (classroom.yml avoid.${locale})`);
    }
  }
  return issues;
}

/** Review rows that must pass for the French text as it is now (docs/classroom/standard.md, Review record). */
const REQUIRED_VERDICTS = ['Sources', 'Safety'];

/** Rows of the Verdicts table of a review record: check, verdict and text, lower case. */
function verdictRows(markdown) {
  return markdown
    .split('\n')
    .filter((l) => l.trim().startsWith('|'))
    .map((l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()))
    .map(([check = '', verdict = '', text = '']) => ({ check: check.toLowerCase(), verdict: verdict.toLowerCase(), text: text.toLowerCase() }));
}

/** Calls fn(where, text) for every string in a value, with its path (a.0.b). */
function eachString(value, at, fn) {
  if (typeof value === 'string') fn(at || '(root)', value);
  else if (Array.isArray(value)) value.forEach((v, i) => eachString(v, at ? `${at}.${i}` : `${i}`, fn));
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) eachString(v, at ? `${at}.${k}` : k, fn);
}

/**
 * Residue, typography and phone numbers: every text line of a kit or of classroom.yml. Invisible characters are
 * checked on every string by the callers. `child`: text read by children or families (stricter about numbers).
 */
function checkLine(file, where, text, locale, helpNumbers, error, child = false) {
  for (const hit of findPatterns(text, FORBIDDEN_PATTERNS)) error(file, `${where}: ${hit.message}`);
  for (const hit of findPatterns(text, SUSPICIOUS_PATTERNS)) error(file, `${where}: ${hit.message}`);
  for (const [re, message] of LOCALE_RULES[/** @type {keyof typeof LOCALE_RULES} */ (locale)] ?? []) {
    if (re.test(text)) error(file, `${where}: ${message}`);
  }
  const phone = findPhoneNumber(text, helpNumbers, { child });
  if (phone?.help) error(file, `${where}: "${phone.match}" is a help-line number (${CRISIS_GUIDELINE}); help lines are never typed into classroom material`);
  else if (phone) error(file, `${where}: "${phone.match}" looks like a phone number; help lines are never typed into classroom material`);
}

/** The app's own rule for claims and the safeguarding box: 8 or more digits, with any separators, is a phone number. */
const APP_PHONE_RE = /\p{Nd}(?:[\s.\-/()]*\p{Nd}){7,}/u;

/** Text rules for classroom.yml (links are names and addresses: only phone numbers are checked there). */
function checkGuidelineText(g, file, helpNumbers, error) {
  eachString(g, '', (where, text) => {
    const locale = where.split('.').find((part) => LOCALES.includes(/** @type {any} */ (part)));
    const invisible = findFormatChar(text, locale);
    if (invisible) error(file, `${where}: invisible character ${invisible}; delete it`);
    const mixed = findMixedScript(text);
    if (mixed) error(file, `${where}: "${mixed}" mixes Latin with Cyrillic or Greek letters; retype it`);
  });
  const check = (where, text, locale, child = false) => {
    checkLine(file, where, text, locale, helpNumbers, error, child);
    const m = APP_PHONE_RE.exec(text);
    if (m && !findPhoneNumber(text, helpNumbers)) error(file, `${where}: "${m[0]}" has 8 or more digits in a row, which the app refuses as a phone number`);
  };
  for (const [i, c] of (Array.isArray(g?.claims) ? g.claims : []).entries()) {
    for (const field of ['statement', 'teacherNote']) {
      for (const [locale, text] of Object.entries(c?.[field] ?? {})) if (typeof text === 'string') check(`claims.${i}.${field}.${locale}`, text, locale, field === 'statement');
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
