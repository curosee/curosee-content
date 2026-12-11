---
name: seo-geo
description: Search (SEO) and answer-engine (GEO/AEO) rules for CuroSee content - titles and meta descriptions, slugs and redirects, what the app must emit for canonical and hreflang, internal links, structured data, quotable answers, trust signals (author, dates, sources), llms.txt, and image alt text. Use when writing or reviewing frontmatter, choosing a slug, planning internal links, preparing a piece for AI answers, or checking an app page's metadata.
---

# SEO and GEO/AEO

Goal: a parent who asks Google, or an AI assistant, "how much screen time for a 4-year-old?" gets a correct, sourced answer quoted from CuroSee, with a link. That needs clear answers, trustworthy signals and clean technical SEO. Never trade accuracy or tone for keywords.

Field names below are from the frontmatter schema (app review `cms.md` §3.2). This skill does not add fields.

## Titles and descriptions

| Field | Rule |
|---|---|
| `title` (H1) | The question or promise in plain words, 60 characters or fewer when possible. No clickbait, no fear words, no "| CuroSee" (the app adds the brand). |
| `seo.title` | Optional. Only when the H1 is too long for search: 60 characters or fewer, unique across the site. |
| `description` | 120-160 characters, in the page language, a complete answer-style sentence that stands alone. No "In this article", no trailing "...", no HTML entities. |
| `imageAlt` | What the image shows, in the page language, 125 characters or fewer. Not a keyword list. |

Every locale has its own `title` and `description`, written for that language (not truncated machine output).

## Slugs and redirects

- The folder name is the `translationKey` and the URL slug for every locale: lowercase ASCII, hyphenated, 3-6 meaningful words, no dates, no stop-word padding (`screen-time-before-bed`, not `the-dangers-of-screens-before-going-to-bed-2024`).
- **Never rename a published folder casually.** If you must, add the old path to `aliases` in every locale file so the app issues a permanent redirect, and say so in the PR.
- Internal links in Markdown are locale-agnostic: `/articles/<key>`, `/courses/<slug>`, `/tools/<tool>`, `/printables`. The app adds the locale prefix. Never hard-code `https://curosee.com/en/...` or old WordPress URLs.

## Canonical, hreflang, lang (app responsibilities; check when reviewing app PRs)

Content agents don't write these tags, but they rely on them. A page is correct when:
- `<html lang="<locale>" dir="rtl|ltr">` is server-rendered (not set after hydration).
- `canonical` points to the page itself in its own locale (never to the home page).
- `hreflang` lists only locales that have a file for this key, plus `x-default` (English or the source locale).
- Missing pages return a real 404; drafts (`draft: true`) and `seo.noindex: true` pages are excluded from the sitemap.
- The sitemap uses the content `updated` date as `lastmod`, not the build time.

If you see one of these broken, open an issue in the app repo; don't work around it in content.

## Answers that can be quoted

Search engines and AI assistants quote short passages that stand alone. The shape of an article comes from its format (`docs/editorial/editorial-line.md`); within it:

1. The first paragraph answers the title in 40-60 words.
2. A heading is a question only when parents type that question. Its section then opens with the answer.
3. A term is explained where it first appears.
4. A fact carries its source and year in the sentence ("WHO (2019) advises...") and a footnote.
5. Comparisons are small tables. They get quoted most.
6. **One page per question.** `main_query` in `docs/editorial/plan.csv` is unique, and `content:check` enforces it. Never one page per age, per app version or per country that says nearly the same thing.

## Structured data

The app writes it from the frontmatter. Content only has to be true.

- **Article:** `title`, `description`, `date`, `updated`, `author`.
- **FAQ:** optional, and usually not there. Google stopped showing FAQ results in May 2026, so never add one for search. Add one only for a real question the text doesn't cover.
- **HowTo:** no longer shown by Google. Nothing to do.

## Trust

- **Author:** `curosee-team` means AI agents, and the page says so. A named person is the author only if that person wrote it. Never invent a reviewer or credentials.
- **Dates:** change `updated` only for a real change.
- **Sources:** footnotes that open and say what we say.
- **Pace:** Google treats many thin pages published at once as spam. 10 new articles a week, each with something only CuroSee has.

## Internal links

- Each article links to at least one tool, course or printable (`content:check` fails without it), and to its topic's main guide once that is published. Use descriptive anchor text ("our screen-time calculator", not "click here").
- Link from the most relevant sentence, not a list dump at the end. 3-6 contextual links per 1,000 words is plenty.
- Courses: `/courses/<slug>` (for example `/courses/screen-smart-families`). Tools: `/tools/screen-time`, `/tools/sleep-risk-calculator`, `/tools/media-plan`, `/tools/family-scheduler`, `/tools/detox-challenge`, `/tools/content-recommender`. Printables: `docs/editorial/editorial-line.md` → What only CuroSee has.
- No orphan pages: when a new article is published, the topic's main guide, if published, links to it.

## llms.txt

The app generates `/llms.txt` (and optionally `/llms-full.txt`) from this repo, following the llmstxt.org format: site purpose, then key sections with one-line descriptions. What content must provide:
- A good `title` and `description` on every published piece (they become the list entries).
- Evidence pages for the core topics (screen time by age, sleep, social media age, gaming), each pointing to `content/guidelines/*.yml` positions.
- Nothing in `draft: true` appears there.

Suggested top-level description for the generator: "CuroSee: free, sourced help for families who want a healthier balance with screens. Courses, articles, tools and printables in English, French, Spanish, Arabic and Persian."

## Images

- Local WebP, 1 MB or less (cover about 1600 px wide); descriptive file names (`family-dinner-no-phones.webp`).
- Alt text in every locale file (`imageAlt` is i18n).
- Decorative inline images: alt `""`. Informative diagrams: alt that states the takeaway, not just "chart".

## Checklist

```
- [ ] title ≤ 60 chars (or seo.title), no brand suffix, no fear words
- [ ] description 120-160 chars, standalone answer, page language
- [ ] slug: ASCII kebab-case, 3-6 words; renamed slugs added to aliases
- [ ] first 40-60 words answer the title
- [ ] facts carry body + year inline and a footnote that opens
- [ ] a link to a tool, course or printable, and to the topic's main guide if published
- [ ] main_query unique in plan.csv
- [ ] image local WebP with localized alt
```
