---
name: seo-geo
description: Search (SEO) and answer-engine (GEO/AEO) rules for CuroSee content - titles and meta descriptions, slugs and redirects, what the app must emit for canonical and hreflang, internal links, FAQ and HowTo structured data, answer-first structure, E-E-A-T signals (author, expert reviewer, dates, sources), llms.txt, and image alt text. Use when writing or reviewing frontmatter, choosing a slug, planning internal links, preparing a piece for AI answers, or checking an app page's metadata.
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

## Answer-first structure (GEO/AEO)

Answer engines quote short, self-contained passages. Structure every article so each part can be lifted out:
1. The first 40-60 words answer the title directly (see `content-writing`).
2. H2s are real questions in the reader's words ("Is YouTube Kids safe for a 5-year-old?"). Each section starts with a 1-2 sentence direct answer, then the detail.
3. Definitions in the first sentence where a term is introduced.
4. Facts carry their source and year inline ("WHO (2019) recommends...") plus a footnote.
5. Comparisons as small tables (WHO vs AAP vs France, from `screen-time.yml`).
6. One canonical page per topic. Before writing, search `content/articles` for an existing piece on the same intent; extend it instead of creating a near duplicate. Duplicates are merged with `aliases`.

## Structured data

The app generates JSON-LD from frontmatter. Content must make it truthful:
- **Article:** needs `title`, `description`, `date`, `updated`, `author` (a real `content/authors/<key>` entry), `image`. The publisher is CuroSee (Organization) in the app.
- **FAQPage:** fill `faq` with 3-5 questions people actually ask and answers of 40-80 words. The app shows them on the page; never put Q&A in `faq` that is not visible. Google restricted FAQ rich results to a few authoritative government and health sites in 2023 and reportedly stopped showing them in 2026, so don't expect a Google snippet. The value is for answer engines and other search engines that read the markup. Keep it honest.
- **HowTo:** Google deprecated HowTo rich results in 2023 (see the Google Search Central post "Changes to HowTo and FAQ rich results", August 2023). Don't add HowTo-specific content for SEO. A clear numbered "Try this offline" section is enough; the app may mark it up if it chooses.
- **BreadcrumbList / Course:** app-generated; names must be localized.

## E-E-A-T (experience, expertise, authority, trust)

- **Author:** `author` points to a real author file with name, role, short bio, credentials and links (`sameAs`). "CuroSee team" is an Organization author, not a Person.
- **Expert review:** health pieces should name a qualified reviewer in the author/reviewer data when one exists. Never invent a reviewer or credentials.
- **Dates:** `date` (first published) and `updated` (last substantive review in this locale) are always set and visible. Update `updated` only for real changes, not typo fixes. Review health pieces at least every 12 months.
- **Sources:** footnotes that resolve (see `content-writing`). Official guidance linked directly.
- **Transparency pages:** About, editorial policy (`docs/editorial-policy.md` is the draft), contact, and help resources must exist and be linked from the footer.
- **Experience:** practical, tested suggestions ("Try this offline") and real-life framing, never fake testimonials.

## Internal links

- Each article links to at least 2 related pieces: one course or tool, and one article or printable. Use descriptive anchor text ("our screen-time calculator", not "click here").
- Link from the most relevant sentence, not a list dump at the end. 3-6 contextual links per 1,000 words is plenty.
- Courses: `/courses/<slug>` (for example `/courses/screen-smart-families`). Tools: `/tools/screen-time`, `/tools/sleep-risk-calculator`, `/tools/media-plan`, `/tools/family-scheduler`, `/tools/detox-challenge`, `/tools/content-recommender`, `/tools/wellbeing-dashboard`. Check that the route still exists before linking.
- No orphan pages: when you publish a new piece, add a link to it from at least one existing related piece (separate commit in the same PR).

## llms.txt

The app generates `/llms.txt` (and optionally `/llms-full.txt`) from this repo, following the llmstxt.org format: site purpose, then key sections with one-line descriptions. What content must provide:
- A good `title` and `description` on every published piece (they become the list entries).
- Evidence pages for the core topics (screen time by age, sleep, social media age, gaming), each pointing to `content/guidelines/*.yml` positions.
- Nothing in `draft: true` appears there.

Suggested top-level description for the generator: "CuroSee: free, evidence-based help for families who want a healthier balance with screens. Courses, articles, tools and printables in English, French, Spanish, Arabic and Persian."

## Images

- Local WebP, 1 MB or less (cover about 1600 px wide); descriptive file names (`family-dinner-no-phones.webp`).
- Alt text in every locale file (`imageAlt` is i18n).
- Decorative inline images: alt `""`. Informative diagrams: alt that states the takeaway, not just "chart".

## Checklist

```
- [ ] title ≤ 60 chars (or seo.title), no brand suffix, no fear words
- [ ] description 120-160 chars, standalone answer, page language
- [ ] slug: ASCII kebab-case, 3-6 words; renamed slugs added to aliases
- [ ] first 40-60 words answer the title; H2s are questions with a direct first sentence
- [ ] facts carry body + year inline and a resolving footnote
- [ ] faq: 3-5 visible, honest Q&As (or none)
- [ ] author is a real author file; date and updated set; reviewer only if real
- [ ] ≥ 2 internal links (course/tool + article/printable), descriptive anchors, routes exist
- [ ] no near-duplicate of an existing piece; new piece linked from an existing one
- [ ] image local WebP with localized alt
```
