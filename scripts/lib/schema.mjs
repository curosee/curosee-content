// Strict frontmatter schemas (zod). Unknown keys fail validation.
// JSON Schema versions are generated into schema/*.schema.json by `npm run schema:build`.
import { z } from 'zod';
import { DATE_RE, HTTPS_URL_RE, KEY_RE, LOCALES, MEDIA_PATH_RE, SITE_PATH_RE } from './config.mjs';

const key = z.string().regex(KEY_RE, 'must be ASCII kebab-case (a-z, 0-9, -)');
const isoDate = z.string().regex(DATE_RE, 'must be a date YYYY-MM-DD');
const locale = z.enum(LOCALES);
const nonEmpty = z.string().trim().min(1);
const sitePath = z.string().regex(SITE_PATH_RE, 'must be a site path starting with a single / (no //, backslashes or spaces)');
const mediaPath = z.string().regex(MEDIA_PATH_RE, 'must be a /media/... path to a .webp/.avif/.jpg/.png/.gif image in this repo (no SVG)');

/**
 * External URL: https only (no http:, javascript:, data: or other schemes), a public domain name, no credentials.
 * The regex also lands in the generated JSON Schema as `pattern`, so editors and the app loader enforce the same rule.
 */
const httpsUrl = z
  .url({ protocol: /^https$/, hostname: z.regexes.domain, normalize: false, error: 'must be an https:// URL' })
  .regex(HTTPS_URL_RE, 'must be an https:// URL (no credentials, spaces or backslashes)')
  .max(2048);

/** Redirect target on our own site: a site path, or an https URL on curosee.com (no open redirects). */
const ownUrl = z
  .url({ protocol: /^https$/, hostname: /^(?:www\.)?curosee\.com$/, normalize: false, error: 'must be an https://curosee.com/ URL' })
  .regex(/^https:\/\/(?:www\.)?curosee\.com(?:[/?#][^\s\\]*)?$/, 'must be an https://curosee.com/ URL');

export const translationSchema = z
  .object({
    status: z.enum(['source', 'machine', 'reviewed']),
    sourceHash: z
      .string()
      .regex(/^[0-9a-f]{16}$/)
      .optional()
      .describe('Hash of the source-locale body this translation was made from (scripts/lib/hash.mjs)'),
    reviewedBy: nonEmpty.optional(),
  })
  .strict();

export const seoSchema = z
  .object({
    title: nonEmpty.max(70).optional(),
    noindex: z.boolean().optional(),
  })
  .strict();

export const faqSchema = z.array(z.object({ q: nonEmpty, a: nonEmpty }).strict());

export const legacySchema = z
  .object({
    wpId: z.number().int().positive().optional(),
    wpSlug: nonEmpty.optional(),
    wpUrl: httpsUrl.optional(),
  })
  .strict();

const draftFields = {
  draft: z.boolean().optional(),
  draftReason: nonEmpty.optional().describe('Why the entry is a draft (required by content:check when draft is true)'),
};

export const articleSchema = z
  .object({
    translationKey: key,
    title: nonEmpty.max(200),
    description: nonEmpty.max(300),
    date: isoDate,
    updated: isoDate.optional(),
    author: key,
    category: key,
    tags: z.array(key).optional(),
    image: mediaPath.optional(),
    imageAlt: nonEmpty.optional(),
    imageCredit: nonEmpty.optional(),
    faq: faqSchema.optional(),
    seo: seoSchema.optional(),
    sourceLocale: locale,
    translation: translationSchema,
    ...draftFields,
    aliases: z.array(sitePath).optional(),
    legacy: legacySchema.optional(),
  })
  .strict();

export const pageSchema = z
  .object({
    translationKey: key,
    title: nonEmpty.max(200),
    description: nonEmpty.max(300),
    updated: isoDate.optional(),
    image: mediaPath.optional(),
    imageAlt: nonEmpty.optional(),
    seo: seoSchema.optional(),
    sourceLocale: locale,
    translation: translationSchema,
    ...draftFields,
    aliases: z.array(sitePath).optional(),
    legacy: legacySchema.optional(),
  })
  .strict();

export const authorSchema = z
  .object({
    translationKey: key,
    name: nonEmpty.max(120),
    role: nonEmpty.max(200).optional(),
    image: mediaPath.optional(),
    sameAs: z.array(httpsUrl).optional(),
    sourceLocale: locale,
    translation: translationSchema,
    ...draftFields,
  })
  .strict();

export const SCHEMAS = { articles: articleSchema, pages: pageSchema, authors: authorSchema };

/** content/taxonomies/categories.yml */
export const categoriesSchema = z.record(
  key,
  z
    .object({
      labels: z.object(Object.fromEntries(LOCALES.map((l) => [l, nonEmpty]))).strict(),
      legacyWpIds: z.array(z.number().int().positive()).optional(),
    })
    .strict(),
);

/** content/missing-locales.yml: translations that are known to be missing, per collection and key. */
export const missingLocalesSchema = z
  .object(
    Object.fromEntries(
      ['articles', 'pages', 'authors'].map((c) => [
        c,
        z.record(key, z.object({ locales: z.array(locale).min(1), reason: nonEmpty }).strict()).optional(),
      ]),
    ),
  )
  .strict();

const redirectTarget = z.object({ collection: z.enum(['articles', 'pages']), key }).strict();

/** content/redirects.generated.json */
export const redirectsSchema = z
  .object({
    $comment: z.string().optional(),
    redirects: z.array(
      z
        .object({
          scope: z.enum(['app', 'cms-host']),
          from: sitePath,
          to: z.union([sitePath, ownUrl]).nullable(),
          status: z.union([z.literal(301), z.literal(308), z.literal(410)]),
          target: redirectTarget.optional(),
          source: z.enum(['wp-permalink', 'wp-legacy-slug', 'wp-page', 'wp-media', 'encoded-slug', 'page-alias', 'spa-route', 'catch-all', 'editorial-merge']),
        })
        .strict(),
    ),
  })
  .strict();
