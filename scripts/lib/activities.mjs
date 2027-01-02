// Offline activity catalog: loading, validation (schema, cross-locale, safety, language lint, catalog balance)
// and the deterministic data file the app imports. Used by content:check and scripts/build-activities.mjs.
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import yaml from 'js-yaml';
import { KEY_RE, LOCALES } from './config.mjs';
import { parseFrontmatter } from './frontmatter.mjs';
import { bodyHash } from './hash.mjs';
import { FORBIDDEN_PATTERNS, findPatterns } from './patterns.mjs';
import {
  AGE_BANDS,
  CATALOG_MINIMUMS,
  GLYPHS_AVAILABLE,
  SHARED_FIELDS,
  TRANSLATED_FIELDS,
  activitySchema,
  materialsSchema,
} from './activities-schema.mjs';

/**
 * @typedef {{ level: 'error' | 'warning', file: string, message: string }} Issue
 * @typedef {{ id: string, locale: string, file: string, data: any, body: string, valid: boolean }} ActivityEntry
 * @typedef {Map<string, Map<string, ActivityEntry>>} ActivityEntries id → locale → entry
 */

/**
 * Hash of the translated fields of an activity file, used as translation.sourceHash.
 * @param {Record<string, unknown>} data
 */
export function activityHash(data) {
  const picked = Object.fromEntries(TRANSLATED_FIELDS.map((f) => [f, data[f] ?? null]));
  return bodyHash(JSON.stringify(picked));
}

/**
 * Words that mean a screen is used. Only the offlineNudge may mention screens or phones (to put them away).
 * Latin words match whole words; Arabic-script terms match at a word start (after an optional ال/و/ب/ل/ف prefix).
 */
export const SCREEN_WORDS = {
  latin: [
    'screens?',
    'phones?',
    'smartphones?',
    'tablets?',
    'tv',
    'television',
    'videos?',
    'apps?',
    'online',
    'internet',
    'youtube',
    'computers?',
    'laptops?',
    'consoles?',
    'écrans?',
    'téléphones?',
    'tablettes?',
    'télé',
    'télévision',
    'vidéos?',
    'applis?',
    'en ligne',
    'ordinateurs?',
    'pantallas?',
    'teléfonos?',
    'móvil(?:es)?',
    'celular(?:es)?',
    'tabletas?',
    'tele',
    'televisión',
    'vídeos?',
    'en línea',
    'ordenador(?:es)?',
    'computadoras?',
    'telefones?',
    'televisão',
    'tevê',
    'aplicativos?',
    'computador(?:es)?',
    'videogames?',
  ],
  arabicScript: ['شاشة', 'شاشات', 'هاتف', 'هواتف', 'جوال', 'تلفاز', 'تلفزيون', 'فيديو', 'إنترنت', 'انترنت', 'تطبيق', 'صفحه‌نمایش', 'صفحه نمایش', 'گوشی', 'موبایل', 'تبلت', 'تلویزیون', 'ویدیو', 'ویدئو', 'اینترنت', 'کامپیوتر', 'رایانه', 'اپلیکیشن'],
};

/** Alcohol and pork are left out of the catalog in every locale (families of many faiths use it). */
export const EXCLUDED_FOOD_WORDS = {
  latin: [
    'wine',
    'beer',
    'alcohol',
    'pork',
    'bacon',
    'ham',
    'lard',
    'gelatine?',
    'sausages?',
    'vin',
    'bières?',
    'alcool',
    'porc',
    'jambon',
    'lardons?',
    'saucissons?',
    'saucisses?',
    'gélatine',
    'vino',
    'cervezas?',
    'cerdo',
    'jamón',
    'tocino',
    'beicon',
    'chorizo',
    'gelatina',
    'vinho',
    'cervejas?',
    'álcool',
    'porco',
    'presunto',
    'toucinho',
    'linguiças?',
    'salsichas?',
    'mortadela',
    'banha',
  ],
  arabicScript: ['خمر', 'نبيذ', 'بيرة', 'كحول', 'خنزير', 'جيلاتين', 'شراب', 'آبجو', 'الکل', 'خوک', 'ژلاتین', 'سوسیس', 'کالباس'],
};

/** Portuguese only: "tela" is cloth in Spanish (una bolsa de tela), a screen in Portuguese. */
const SCREEN_PT = /(?<![\p{L}\p{N}])telas?(?![\p{L}\p{N}])/iu;

const latinRe = (words) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
const SCREEN_LATIN = latinRe(SCREEN_WORDS.latin);
const FOOD_LATIN = latinRe(EXCLUDED_FOOD_WORDS.latin);

/**
 * @param {string} text
 * @param {{ latin: string[], arabicScript: string[] }} list
 * @param {RegExp} latin
 * @returns {string | null} the matched word
 */
function findWord(text, list, latin) {
  const m = latin.exec(text);
  if (m) return m[0];
  const a = arabicScriptRe(list).exec(text);
  return a ? a[1] : null;
}

/** @type {WeakMap<object, RegExp>} */
const arabicCache = new WeakMap();
/**
 * Arabic-script terms match at the start of a word, optionally after a clitic prefix (ال، و، ب، ل، ف، بال، ...),
 * with any suffix (plural, possessive). So "بيرة" (beer) matches "البيرة" but not "كبيرة" (big).
 * @param {{ arabicScript: string[] }} list
 */
function arabicScriptRe(list) {
  let re = arabicCache.get(list);
  if (!re) {
    re = new RegExp(`(?<![\\p{L}\\p{M}\\u200c])(?:وال|بال|فال|كال|لل|ال|و|ب|ل|ف)?(${list.arabicScript.join('|')})`, 'u');
    arabicCache.set(list, re);
  }
  return re;
}

/** @param {any} data @returns {[string, string][]} field → text, for every translated text field */
function textFields(data) {
  const out = [];
  for (const f of ['title', 'summary', 'offlineNudge', 'safetyNote']) if (typeof data[f] === 'string') out.push([f, data[f]]);
  if (Array.isArray(data.steps)) data.steps.forEach((s, i) => typeof s === 'string' && out.push([`steps.${i}`, s]));
  return out;
}

/**
 * Locale typography and script rules (content-translation skill). Returns warnings and errors.
 * @param {string} locale @param {string} field @param {string} text
 * @returns {{ level: 'error' | 'warning', message: string }[]}
 */
export function lintLocaleText(locale, field, text) {
  const out = [];
  if (locale === 'fa') {
    if (/[يك]/.test(text)) out.push({ level: 'error', message: `${field}: Arabic ي/ك in Persian text; use ی/ک` });
    if (/[0-9]/.test(text)) out.push({ level: 'warning', message: `${field}: Western digits in Persian text; use ۰-۹` });
  }
  if (locale === 'ar' || locale === 'fa') {
    if (/[a-z]{3,}/i.test(text)) out.push({ level: 'warning', message: `${field}: Latin-script word in ${locale} text` });
    if (/[؀-ۿ]\s*[,?;]/.test(text)) out.push({ level: 'warning', message: `${field}: use Arabic punctuation (، ؟ ؛)` });
  }
  if (locale === 'fr' && / [?!:;»]|« /.test(text)) {
    out.push({ level: 'warning', message: `${field}: French typography needs a non-breaking space before ? ! : ; » and after «` });
  }
  if ((locale === 'ar' || locale === 'fa') && !/[؀-ۿ]/.test(text)) {
    out.push({ level: 'error', message: `${field}: no Arabic-script text in the ${locale} file` });
  }
  return out;
}

/**
 * Reads content/activities/<id>/index.<locale>.md.
 * @param {string} contentDir
 * @returns {Promise<{ entries: ActivityEntries, issues: Issue[] }>}
 */
export async function loadActivities(contentDir) {
  /** @type {Issue[]} */
  const issues = [];
  /** @type {ActivityEntries} */
  const entries = new Map();
  const dir = path.join(contentDir, 'activities');
  if (!existsSync(dir)) return { entries, issues };
  const dirents = (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
  for (const dirent of dirents) {
    const full = path.join(dir, dirent.name);
    if (dirent.name.startsWith('.')) continue;
    if (!dirent.isDirectory()) {
      issues.push({ level: 'error', file: full, message: 'unexpected file; activities are folders content/activities/<id>/index.<locale>.md' });
      continue;
    }
    const id = dirent.name;
    if (!KEY_RE.test(id)) issues.push({ level: 'error', file: full, message: 'folder name must be ASCII kebab-case (a-z, 0-9, -)' });
    /** @type {Map<string, ActivityEntry>} */
    const byLocale = new Map();
    entries.set(id, byLocale);
    for (const f of (await readdir(full, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(full, f.name);
      if (f.name.startsWith('.')) continue;
      const m = /^index\.([a-z]{2})\.md$/.exec(f.name);
      if (!f.isFile() || !m || !LOCALES.includes(/** @type {any} */ (m[1]))) {
        issues.push({ level: 'error', file, message: `unexpected file; expected index.<${LOCALES.join('|')}>.md` });
        continue;
      }
      let parsed;
      try {
        parsed = parseFrontmatter(await readFile(file, 'utf8'));
      } catch (e) {
        issues.push({ level: 'error', file, message: `invalid YAML frontmatter: ${/** @type {Error} */ (e).message.split('\n')[0]}` });
        continue;
      }
      if (!parsed.hasFrontmatter) {
        issues.push({ level: 'error', file, message: 'missing --- frontmatter ---' });
        continue;
      }
      const result = activitySchema.safeParse(parsed.data);
      if (!result.success) {
        for (const issue of result.error.issues) issues.push({ level: 'error', file, message: `frontmatter ${issue.path.join('.') || '(root)'}: ${issue.message}` });
      }
      byLocale.set(m[1], { id, locale: m[1], file, data: parsed.data, body: parsed.body, valid: result.success });
    }
    if (byLocale.size === 0) issues.push({ level: 'error', file: full, message: 'empty activity folder' });
  }
  return { entries, issues };
}

/**
 * @param {string} file content/taxonomies/materials.yml
 * @returns {Promise<{ materials: Record<string, any> | null, issues: Issue[] }>}
 */
export async function loadMaterials(file) {
  if (!existsSync(file)) return { materials: null, issues: [{ level: 'error', file, message: 'missing file (activity materials and their labels)' }] };
  let data;
  try {
    data = yaml.load(await readFile(file, 'utf8'), { schema: yaml.CORE_SCHEMA }) ?? {};
  } catch (e) {
    return { materials: null, issues: [{ level: 'error', file, message: `invalid YAML: ${/** @type {Error} */ (e).message.split('\n')[0]}` }] };
  }
  const result = materialsSchema.safeParse(data);
  if (!result.success) {
    return { materials: null, issues: result.error.issues.map((i) => ({ level: 'error', file, message: `${i.path.join('.') || '(root)'}: ${i.message}` })) };
  }
  return { materials: result.data, issues: [] };
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Cross-file, safety, language and catalog-balance rules.
 * @param {{ entries: ActivityEntries, materials: Record<string, any> | null, materialsFile: string, activitiesDir: string,
 *   minimums?: typeof CATALOG_MINIMUMS | null }} input
 * @returns {Issue[]}
 */
export function validateActivities({ entries, materials, materialsFile, activitiesDir, minimums = CATALOG_MINIMUMS }) {
  /** @type {Issue[]} */
  const issues = [];
  const error = (file, message) => issues.push({ level: 'error', file, message });
  const warn = (file, message) => issues.push({ level: 'warning', file, message });
  const usedMaterials = new Set();
  /** @type {Map<string, string[]>} planned glyph → activity ids */
  const plannedGlyphs = new Map();
  /** @type {Map<string, Map<string, string>>} locale → title → id */
  const titles = new Map(LOCALES.map((l) => [l, new Map()]));

  for (const [id, byLocale] of entries) {
    const folder = path.join(activitiesDir, id);
    const any = [...byLocale.values()][0];
    if (!any) continue;
    const sourceLocale = any.data.sourceLocale;
    const source = byLocale.get(sourceLocale);
    if (!source) {
      error(folder, `sourceLocale "${sourceLocale}" has no file index.${sourceLocale}.md`);
      continue;
    }
    for (const l of LOCALES) if (!byLocale.has(l)) error(folder, `missing locale ${l} (every activity ships in all ${LOCALES.length} locales)`);

    const s = source.data;
    const sourceHash = activityHash(s);
    for (const entry of byLocale.values()) {
      const { data, file, locale } = entry;
      if (data.id !== id) error(file, `id "${data.id}" must equal the folder name "${id}"`);
      if (entry.body.trim()) error(file, 'activity files have no body; put everything in the frontmatter');
      for (const f of SHARED_FIELDS) if (!same(data[f], s[f])) error(file, `${f} differs from the source locale (${sourceLocale}); shared fields are identical in every locale`);
      if (Boolean(data.safetyNote) !== Boolean(s.safetyNote)) error(file, 'safetyNote must be present in every locale when the source has one (and only then)');
      if (Array.isArray(data.steps) && Array.isArray(s.steps) && data.steps.length !== s.steps.length) {
        error(file, `has ${data.steps.length} steps; the source has ${s.steps.length}`);
      }
      const status = data.translation?.status;
      if (locale === sourceLocale && status !== 'source') error(file, 'the sourceLocale file must have translation.status: source');
      if (locale !== sourceLocale) {
        if (status === 'source') error(file, `translation.status is "source" but sourceLocale is ${sourceLocale}`);
        if (!data.translation?.sourceHash) error(file, 'translation.sourceHash is required (npm run activities:hash)');
        else if (data.translation.sourceHash !== sourceHash) warn(file, `translation is stale: source changed (sourceHash ${data.translation.sourceHash} != ${sourceHash})`);
      }
      if (data.draft === true && !data.draftReason) error(file, 'draft: true needs a draftReason');

      // Language and safety lint on every translated string.
      for (const [field, text] of textFields(data)) {
        for (const hit of findPatterns(text, FORBIDDEN_PATTERNS)) error(file, `${field}: ${hit.message}`);
        if (field !== 'offlineNudge') {
          const w = findWord(text, SCREEN_WORDS, SCREEN_LATIN) ?? (locale === 'pt' ? (SCREEN_PT.exec(text)?.[0] ?? null) : null);
          if (w) error(file, `${field}: mentions a screen ("${w}"); activities are screen-free (only offlineNudge may mention putting devices away)`);
        }
        const food = findWord(text, EXCLUDED_FOOD_WORDS, FOOD_LATIN);
        if (food) error(file, `${field}: "${food}"; the catalog leaves out alcohol and pork in every locale`);
        for (const l of lintLocaleText(locale, field, text)) (l.level === 'error' ? error : warn)(file, l.message);
      }
      if (typeof data.title === 'string') {
        const seen = titles.get(locale);
        const k = data.title.toLocaleLowerCase(locale);
        if (seen?.has(k) && seen.get(k) !== id) error(file, `title "${data.title}" is also used by ${seen.get(k)}`);
        seen?.set(k, id);
      }
    }

    // Safety rules (source file; shared fields are identical everywhere).
    const file = source.file;
    const hazards = new Set(s.hazards ?? []);
    const bands = new Set(s.ageBands ?? []);
    const mats = Array.isArray(s.materials) ? s.materials : [];
    for (const m of mats) {
      usedMaterials.add(m);
      const def = materials?.[m];
      if (materials && !def) {
        error(file, `unknown material "${m}" (add it to content/taxonomies/materials.yml; common household items only)`);
        continue;
      }
      if (!def) continue;
      if (bands.has('0-2') && !def.under3) error(file, `material "${m}" is not safe under 3 (choking, cord or sharp point) but the activity includes ages 0-2`);
      if (def.sharp && !hazards.has('sharp')) error(file, `material "${m}" is sharp: add hazard "sharp" and a safetyNote`);
      if (def.food && !hazards.has('food-allergy')) error(file, `material "${m}" is food: add hazard "food-allergy" and a safetyNote`);
    }
    if (hazards.size && !s.safetyNote) error(file, `hazards ${[...hazards].join(', ')} need a safetyNote`);
    if (hazards.size && s.supervision !== 'active') error(file, `hazards ${[...hazards].join(', ')} need supervision: active`);
    if (bands.has('0-2') && s.supervision !== 'active') error(file, 'activities for ages 0-2 need supervision: active');
    if (bands.has('0-2') && (hazards.has('heat') || hazards.has('sharp'))) error(file, 'heat or sharp hazards are not allowed for ages 0-2');
    if (bands.has('0-2') && s.prep === 'some') warn(file, 'prep: some for ages 0-2; keep toddler activities simple');
    if (s.skills?.includes('cooking') && !hazards.has('food-allergy') && mats.some((m) => materials?.[m]?.food)) error(file, 'cooking with food needs hazard "food-allergy"');
    if (s.durationMax !== undefined && s.durationMax === s.durationMin) warn(file, 'durationMax equals durationMin; drop durationMax');
    if (!GLYPHS_AVAILABLE.includes(s.glyph)) (plannedGlyphs.get(s.glyph) ?? plannedGlyphs.set(s.glyph, []).get(s.glyph))?.push(id);
  }

  if (plannedGlyphs.size) {
    const n = [...plannedGlyphs.values()].reduce((sum, ids) => sum + ids.length, 0);
    warn(activitiesDir, `${n} activities use ${plannedGlyphs.size} pictograms that are not drawn yet (${[...plannedGlyphs.keys()].sort().join(', ')}); the app falls back to a generic pictogram until they exist (glyphAvailable in data/activities.json)`);
  }

  if (materials) {
    for (const [m, def] of Object.entries(materials)) {
      for (const l of LOCALES) for (const hit of lintLocaleText(l, `${m}.labels.${l}`, def.labels[l])) (hit.level === 'error' ? error : warn)(materialsFile, hit.message);
      if (def.sharp && def.under3) error(materialsFile, `${m}: a sharp material cannot be under3: true`);
    }
    for (const m of Object.keys(materials)) if (!usedMaterials.has(m) && entries.size) warn(materialsFile, `material "${m}" is not used by any activity`);
  }

  if (minimums && entries.size) issues.push(...checkBalance(entries, minimums, activitiesDir));
  return issues;
}

/**
 * Catalog balance: counts published activities per facet (source locale data).
 * @param {ActivityEntries} entries @param {typeof CATALOG_MINIMUMS} min @param {string} dir
 * @returns {Issue[]}
 */
export function checkBalance(entries, min, dir) {
  /** @type {Issue[]} */
  const issues = [];
  const published = [...entries.values()].map((b) => b.get('en') ?? [...b.values()][0]).filter((e) => e && e.data.draft !== true);
  const count = (pred) => published.filter((e) => pred(e.data)).length;
  if (published.length < min.total) issues.push({ level: 'warning', file: dir, message: `${published.length} published activities; the launch catalog needs ${min.total}` });
  for (const band of AGE_BANDS) {
    const n = count((d) => d.ageBands?.includes(band));
    if (n < min.perAgeBand) issues.push({ level: 'error', file: dir, message: `age band ${band} has ${n} activities; at least ${min.perAgeBand} needed` });
  }
  for (const [setting, want] of Object.entries(min.setting)) {
    const n = count((d) => d.setting === setting || d.setting === 'both');
    if (n < want) issues.push({ level: 'warning', file: dir, message: `setting ${setting} (incl. both) has ${n} activities; aim for ${want}` });
  }
  for (const [occasion, want] of Object.entries(min.occasion)) {
    const n = count((d) => d.occasions?.includes(occasion));
    if (n < want) issues.push({ level: 'warning', file: dir, message: `occasion ${occasion} has ${n} activities; aim for ${want}` });
  }
  const seasonal = count((d) => Array.isArray(d.season) && !d.season.includes('any'));
  if (seasonal < min.seasonal) issues.push({ level: 'warning', file: dir, message: `${seasonal} seasonal activities; aim for ${min.seasonal}` });
  return issues;
}

/**
 * Facet counts for reports (source locale data, published only).
 * @param {ActivityEntries} entries
 */
export function catalogStats(entries) {
  const published = [...entries.values()].map((b) => b.get('en') ?? [...b.values()][0]).filter((e) => e && e.data.draft !== true);
  /** @type {Record<string, Record<string, number>>} */
  const stats = { ageBands: {}, setting: {}, occasions: {}, season: {}, energy: {} };
  const bump = (facet, k) => (stats[facet][k] = (stats[facet][k] ?? 0) + 1);
  for (const { data } of published) {
    for (const b of data.ageBands ?? []) bump('ageBands', b);
    bump('setting', data.setting);
    for (const o of data.occasions ?? []) bump('occasions', o);
    for (const s of data.season ?? []) bump('season', s);
    bump('energy', data.energy);
  }
  return { total: published.length, ...stats };
}

/**
 * Deterministic data file for the app: published activities sorted by id, fields in a fixed order, no timestamps.
 * @param {ActivityEntries} entries @param {Record<string, any>} materials
 */
export function buildActivitiesData(entries, materials) {
  const ids = [...entries.keys()].sort();
  const activities = [];
  const used = new Set();
  for (const id of ids) {
    const byLocale = entries.get(id);
    if (!byLocale) continue;
    const any = [...byLocale.values()][0];
    const source = byLocale.get(any?.data.sourceLocale);
    if (!source || source.data.draft === true) continue;
    const d = source.data;
    for (const m of d.materials) used.add(m);
    /** @type {Record<string, any>} */
    const i18n = {};
    for (const l of LOCALES) {
      const e = byLocale.get(l);
      if (!e) continue;
      i18n[l] = {
        title: e.data.title,
        summary: e.data.summary,
        steps: e.data.steps,
        offlineNudge: e.data.offlineNudge,
        ...(e.data.safetyNote ? { safetyNote: e.data.safetyNote } : {}),
        translation: e.data.translation.status,
      };
    }
    activities.push({
      id,
      ageBands: AGE_BANDS.filter((b) => d.ageBands.includes(b)),
      durationMin: d.durationMin,
      durationMax: d.durationMax ?? d.durationMin,
      setting: d.setting,
      season: d.season,
      occasions: d.occasions,
      energy: d.energy,
      who: d.who,
      prep: d.prep,
      supervision: d.supervision,
      skills: d.skills,
      materials: d.materials,
      hazards: d.hazards ?? [],
      glyph: d.glyph,
      glyphAvailable: GLYPHS_AVAILABLE.includes(d.glyph),
      pairsWith: d.pairsWith ?? [],
      sourceLocale: d.sourceLocale,
      i18n,
    });
  }
  /** @type {Record<string, any>} */
  const mats = {};
  for (const k of Object.keys(materials).sort()) {
    if (!used.has(k)) continue;
    mats[k] = { labels: Object.fromEntries(LOCALES.map((l) => [l, materials[k].labels[l]])), under3: materials[k].under3 };
  }
  return {
    $comment: 'Generated by npm run activities:build from content/activities and content/taxonomies/materials.yml. Do not edit.',
    schemaVersion: /** @type {const} */ (1),
    locales: [...LOCALES],
    ageBands: [...AGE_BANDS],
    materials: mats,
    activities,
  };
}

/** Serialized form of the data file (stable formatting, trailing newline). @param {unknown} data */
export const serializeActivitiesData = (data) => `${JSON.stringify(data, null, 2)}\n`;
