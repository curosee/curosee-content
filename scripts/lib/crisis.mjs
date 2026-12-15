// content/guidelines/crisis-resources.yml: schema, cross-checks and the Markdown of the help page's
// "help lines by country" section. Only verified entries are ever rendered.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import yaml from 'js-yaml';
import { z } from 'zod';
import { CONTENT_DIR, DATE_RE, HTTPS_URL_RE, LOCALES, RTL_LOCALES } from './config.mjs';

export const CRISIS_FILE = path.join(CONTENT_DIR, 'guidelines', 'crisis-resources.yml');
/** Verified entries older than this are reported (they must be checked again before they are shown). */
export const MAX_AGE_DAYS = 184;

const nonEmpty = z.string().trim().min(1);
const isoDate = z.string().regex(DATE_RE, 'must be a date YYYY-MM-DD');
const httpsUrl = z.string().regex(HTTPS_URL_RE, 'must be an https:// URL');
const localized = z.object(Object.fromEntries(LOCALES.map((l) => [l, nonEmpty]))).strict();
const phone = z.string().regex(/^[*#+]?[\d][\d -]*$/, 'must be a phone number (digits, spaces, hyphens; quoted in YAML)');
const verified = z.object({ date: isoDate, url: httpsUrl, method: nonEmpty }).strict();
const iso2 = z.string().regex(/^[A-Z]{2}$/, 'must be an ISO 3166-1 alpha-2 code');

const helplineSchema = z
  .object({
    id: z.string().regex(/^[a-z]{2}-[a-z0-9-]+$/),
    name: nonEmpty,
    phone: phone.optional(),
    sms: phone.optional(),
    smsKeyword: z.partialRecord(z.enum(LOCALES), nonEmpty).optional(),
    chatUrl: httpsUrl.optional(),
    area: nonEmpty.optional(),
    topics: z.array(nonEmpty),
    audience: nonEmpty.optional(),
    hours: z.object({ days: nonEmpty, from: nonEmpty.optional(), to: nonEmpty.optional() }).strict().optional(),
    cost: nonEmpty.optional(),
    url: httpsUrl.optional(),
    notes: nonEmpty.optional(),
    status: z.enum(['verified', 'unverified']),
    verified: verified.optional(),
  })
  .strict()
  .refine((h) => h.status !== 'verified' || (h.verified && h.url && (h.phone || h.sms || h.chatUrl)), 'a verified help line needs verified {date, url, method}, url, and a phone, sms or chatUrl')
  .refine((h) => h.status !== 'verified' || h.topics.length > 0, 'a verified help line needs at least one topic');

const countrySchema = z
  .object({
    name: localized,
    emergency: z.array(z.object({ number: phone, service: nonEmpty }).strict()),
    verifiedEmergency: verified.optional(),
    helplines: z.array(helplineSchema),
  })
  .strict();

const labelMap = z.record(z.string(), localized);

export const crisisSchema = z
  .object({
    schemaVersion: z.literal(2),
    id: z.literal('crisis-resources'),
    lastVerified: isoDate,
    reviewEvery: nonEmpty,
    status: z.enum(['draft', 'reviewed']),
    international: z.record(z.string(), z.object({ name: nonEmpty, url: httpsUrl, description: nonEmpty, countryUrlPattern: nonEmpty.optional(), verified }).strict()),
    localeDefaults: z.object(Object.fromEntries(LOCALES.map((l) => [l, z.object({ emergencyRule: nonEmpty, directory: nonEmpty }).strict()]))).strict(),
    localeCountries: z.object(Object.fromEntries(LOCALES.map((l) => [l, z.array(iso2)]))).strict(),
    labels: z
      .object({ numbersHeading: localized, numbersIntro: localized, emergency: localized, noHelpline: localized, service: labelMap, topic: labelMap, hours: labelMap, cost: labelMap, text: localized, textNumber: localized, chat: localized, area: labelMap })
      .strict(),
    countries: z.record(iso2, countrySchema),
  })
  .strict();

/** @returns {Promise<{ data: any, problems: { level: 'error' | 'warning', message: string }[] } | null>} null when the file is absent */
export async function loadCrisis(today = new Date()) {
  if (!existsSync(CRISIS_FILE)) return null;
  /** @type {{ level: 'error' | 'warning', message: string }[]} */
  const problems = [];
  const error = (message) => problems.push({ level: 'error', message });
  const warn = (message) => problems.push({ level: 'warning', message });
  let raw;
  try {
    raw = yaml.load(await readFile(CRISIS_FILE, 'utf8'), { schema: yaml.CORE_SCHEMA });
  } catch (e) {
    error(`invalid YAML: ${/** @type {Error} */ (e).message.split('\n')[0]}`);
    return { data: null, problems };
  }
  const parsed = crisisSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) error(`${issue.path.join('.') || '(root)'}: ${issue.message}`);
    return { data: null, problems };
  }
  const data = /** @type {any} */ (parsed.data);

  const known = (kind, code, where) => {
    if (!Object.hasOwn(data.labels[kind], code)) error(`${where}: unknown ${kind} "${code}" (add it to labels.${kind})`);
  };
  const fresh = (v, where) => {
    const age = (today.getTime() - Date.parse(v.date)) / 86_400_000;
    if (age > MAX_AGE_DAYS) warn(`${where}: verified ${v.date}, more than 6 months ago; check it again`);
  };
  const ids = new Set();
  for (const [code, c] of Object.entries(data.countries)) {
    for (const e of c.emergency) known('service', e.service, code);
    if (c.emergency.length && !c.verifiedEmergency) warn(`${code}: emergency numbers are not verified and stay hidden`);
    if (c.verifiedEmergency) fresh(c.verifiedEmergency, `${code} emergency`);
    for (const h of c.helplines) {
      if (ids.has(h.id)) error(`duplicate help line id ${h.id}`);
      ids.add(h.id);
      if (!h.id.startsWith(`${code.toLowerCase()}-`)) error(`${h.id}: id must start with ${code.toLowerCase()}-`);
      for (const t of h.topics) known('topic', t, h.id);
      if (h.cost) known('cost', h.cost, h.id);
      if (h.area) known('area', h.area, h.id);
      if (h.hours) {
        known('hours', h.hours.days, h.id);
        if (h.hours.days !== 'always' && !(h.hours.from && h.hours.to)) error(`${h.id}: hours need from and to`);
      }
      if (h.status === 'verified') fresh(h.verified, h.id);
    }
  }
  for (const l of LOCALES) {
    if (!data.international[data.localeDefaults[l].directory]) error(`localeDefaults.${l}: unknown directory`);
    for (const code of data.localeCountries[l]) if (!data.countries[code]) error(`localeCountries.${l}: unknown country ${code}`);
  }
  return { data: problems.some((p) => p.level === 'error') ? null : data, problems };
}

/** Phone numbers with spaces or symbols read in the wrong order in RTL text, so isolate them (LRI ... PDI). */
function ltr(locale, text) {
  return RTL_LOCALES.includes(locale) && /[^\d]/.test(text) ? `\u2066${text}\u2069` : text;
}

function telLink(locale, number) {
  return `[${ltr(locale, number.replace('*', '\\*'))}](tel:${number.replace(/[ -]/g, '')})`;
}

function fill(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, k) => values[k]);
}

function localDigits(locale, text) {
  return locale === 'fa' ? text.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]) : text;
}

function localTime(locale, time) {
  const [h, m] = time.split(':');
  if (locale === 'fr') return m === '00' ? `${h}\u00a0h` : `${h}\u00a0h\u00a0${m}`;
  if (locale === 'pt') return m === '00' ? `${h}h` : `${h}h${m}`;
  return localDigits(locale, time);
}

function localDate(locale, date) {
  const tag = { ar: 'ar-u-nu-latn-ca-gregory', fa: 'fa-u-ca-gregory' }[locale] ?? locale;
  return new Intl.DateTimeFormat(tag, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}

/** One help line as a list item. */
function helplineItem(labels, h, locale) {
  const comma = RTL_LOCALES.includes(locale) ? '، ' : ', ';
  const capital = (s) => s.charAt(0).toLocaleUpperCase(locale) + s.slice(1);
  const parts = [];
  const name = h.area ? `${h.name} (${labels.area[h.area][locale]})` : h.name;
  const ways = [];
  if (h.phone) ways.push(telLink(locale, h.phone));
  if (h.sms && h.smsKeyword) {
    const keyword = h.smsKeyword[locale] ?? h.smsKeyword.en ?? Object.values(h.smsKeyword)[0];
    ways.push(fill(labels.text[locale], { keyword: ltr(locale, keyword), number: ltr(locale, h.sms) }));
  } else if (h.sms) {
    ways.push(fill(labels.textNumber[locale], { number: ltr(locale, h.sms) }));
  }
  if (h.chatUrl) ways.push(labels.chat[locale]);
  parts.push(`${capital(h.topics.map((t) => labels.topic[t][locale]).join({ fr: '\u202f; ', ar: '؛ ', fa: '؛ ' }[locale] ?? '; '))}.`);
  const when = [];
  if (h.hours) when.push(h.hours.days === 'always' ? labels.hours.always[locale] : fill(labels.hours[h.hours.days][locale], { from: localTime(locale, h.hours.from), to: localTime(locale, h.hours.to) }));
  if (h.cost) when.push(when.length ? labels.cost[h.cost][locale] : capital(labels.cost[h.cost][locale]));
  if (when.length) parts.push(`${when.join(comma)}.`);
  const host = new URL(h.url).hostname.replace(/^www\./, '');
  parts.push(`[${host}](${h.url})`);
  const colon = locale === 'fr' ? '\u00a0:' : ':';
  return `- **${name}**${colon} ${capital(ways.join(comma))}. ${parts.join(' ')}`;
}

/** The body of the "help lines by country" section for one locale (without its heading). */
export function renderNumbersSection(data, locale) {
  const { labels } = data;
  const colon = locale === 'fr' ? '\u00a0:' : ':';
  const comma = RTL_LOCALES.includes(locale) ? '، ' : ', ';
  const out = [fill(labels.numbersIntro[locale], { date: localDate(locale, data.lastVerified) })];
  for (const code of data.localeCountries[locale]) {
    const c = data.countries[code];
    out.push(`### ${c.name[locale]}`);
    const items = [];
    if (c.verifiedEmergency && c.emergency.length) {
      const list = c.emergency.map((e) => `${telLink(locale, e.number)} (${labels.service[e.service][locale]})`).join(comma);
      items.push(`- **${labels.emergency[locale]}**${colon} ${list}.`);
    }
    const shown = c.helplines.filter((h) => h.status === 'verified');
    for (const h of shown) items.push(helplineItem(labels, h, locale));
    if (items.length) out.push(items.join('\n'));
    if (!shown.length) out.push(labels.noHelpline[locale]);
  }
  return out.join('\n\n');
}

/** Replaces (or finds missing) the generated section of a help page body. Returns null when the heading is absent. */
export function withNumbersSection(body, data, locale) {
  const heading = `## ${data.labels.numbersHeading[locale]}`;
  const lines = body.split('\n');
  const start = lines.findIndex((l) => l.trim() === heading);
  if (start === -1) return null;
  let end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  if (end === -1) end = lines.length;
  return [...lines.slice(0, start + 1), '', renderNumbersSection(data, locale), '', ...lines.slice(end)].join('\n');
}
