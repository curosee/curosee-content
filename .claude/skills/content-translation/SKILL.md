---
name: content-translation
description: How to translate and localize CuroSee content into en, fr, es, ar, fa and pt (RTL for ar and fa; pt is Brazilian Portuguese) - culturally adapted, not literal. Covers the source/translation file model, the sourceHash staleness workflow, translation status values, the glossary, what may stay in English, RTL and script rules (Persian ی/ک, ZWNJ, digits), help wording, and the checks before publishing. Use when creating, updating or reviewing any non-source locale file, or when a source file changed and its translations are stale.
---

# Content translation

One agent translates, another compares with the source (prompts: `docs/editorial/playbook.md`). A translation is good when a parent in that language would think it was written for them: same facts, same safety rules, natural wording, local examples and local help.

Read first: `content/guidelines/glossary.yml` (approved terms), `content/guidelines/screen-time.yml` (its `plain` texts are the approved wording for age guidance) and `docs/editorial/editorial-line.md` (the same voice in every language).

## File model (schema: app review `cms.md` §3.2)

- One folder per piece: `content/<type>/<key>/index.<locale>.md`. The folder name is the `translationKey` and the shared URL slug. Never rename it.
- One file is the source. Its `sourceLocale` names it and its `translation.status` is `source`.
- Every other locale file carries `translation: { status, sourceHash }`.
  - `machine`: AI translation, not yet checked by a person.
  - `reviewed`: a fluent human reviewer checked it against the source. Only a human sets this.
- `sourceHash` is the hash of the source body when you translated it. When the source changes, its hash no longer matches and `content:check` reports the translation as stale.
- A missing locale file means "not translated yet": list it in `content/missing-locales.yml`. Never create an empty or placeholder file.
- Frontmatter fields marked `i18n` in the schema are translated (`title`, `description`, `imageAlt`, `faq`, `seo`, `updated`). Fields marked `duplicate` are copied unchanged (`date`, `author`, `category`, `tags`, `image`, `sourceLocale`, `draft`, `aliases`).

## Workflow

1. Read the whole source file and the existing translation, if any.
2. If the translation exists and only part of the source changed, update only the changed parts. Keep reviewed wording elsewhere.
3. Translate meaning, not words (see "Adapt, don't transliterate").
4. Set `translation.status: machine` and the `sourceHash` printed by `npm run content:hash -- <key>`. For activities: `npm run activities:hash -- --write <id>`, then `npm run activities:build`.
5. Run the QA checks below and `npm run content:check`.
6. Commit `i18n(<locale>): <key>`. Tell the language checker what you could not adapt.

Never mark your own work `reviewed`. Never translate from a translation; always from the source file.

## Adapt, don't transliterate

- Natural sentences in the target language at the same plain reading level. Restructure sentences when needed.
- Replace examples that don't travel (US school grades, Thanksgiving, dollars, miles, imperial units) with neutral or local ones. Use metric units and local date formats.
- Advice by age: lead with the reader's own country when `screen-time.yml` has it (the French commission in `fr`). Keep every position the source shows, each with its name and year.
- No help-line number in an article. Copy the sentences of `docs/editorial/help-wording.md` in your language.
- Translate safety sentences first and completely: a lost "not" or "today" can harm a child.
- Respect family diversity and faith practices without stereotypes. Do not add religious references the source does not have.
- Idioms: drop or replace with a plain phrase.

## What stays in English

- Brand and product names in `glossary.yml` → `doNotTranslate` (CuroSee, YouTube, TikTok...).
- Titles of cited English sources, journal names, DOIs and URLs (add a translated gloss in parentheses if the title matters).
- Code-like tokens: footnote markers `[^1]`, link targets, `{placeholders}`, frontmatter keys and enum values.
- Course lessons are translated in the course repo, under its own rules (`docs/format.md` → Translations, in `curosee/digital-wellbeing-courses`): reserved headings and keys stay in English there.

Everything a reader sees otherwise is translated: headings, alt text, FAQ, descriptions, link text, table headers, image captions. Category labels come from `content/taxonomies/`, not from free text.

## Locale notes

| Locale | Register and script |
|---|---|
| `en` | International English, US spelling for UI consistency. |
| `fr` | "Vous" to the reader. French typography: non-breaking space before `: ; ? !` and inside « guillemets ». |
| `es` | "Tú" to the reader, neutral Spanish understandable in Spain and Latin America (avoid "vosotros" forms and regional slang where a neutral form exists). |
| `ar` | Modern Standard Arabic, warm and simple, plural "you" (أنتم) for parents. Western digits (0-9) unless the owner decides `ar-u-nu-arab`. |
| `fa` | Friendly-formal Persian ("شما"). Persian digits (۰-۹) in prose. Persian letters ی and ک, never Arabic ي and ك. Correct ZWNJ (نیم‌فاصله): می‌شود، کتاب‌ها، خانه‌ای. |
| `pt` | Brazilian Portuguese, "você" to the reader ("vocês" to parents together), readable in Portugal, Angola and Mozambique: no slang. Approved terms, numbers and dates: `docs/editorial/pt-style.md`. Typographic quotes (“ ”), decimal comma. |

## RTL (ar, fa)

- Write the text in logical order; never insert manual direction marks to "fix" display unless a bidi run actually breaks.
- No HTML, `<bdi>` included: `content:check` refuses it. If a Latin name or a time reads badly next to punctuation, rewrite the sentence around it.
- No alignment or direction classes in Markdown (`has-text-align-right`, `style="direction:..."`). The app sets `dir`.
- Punctuation: Arabic comma `،`, question mark `؟` and semicolon `؛` in both ar and fa.
- Lists, footnotes and tables must still read right to left; check the rendered preview.

## Before you commit

```
- [ ] Every source paragraph, list item, heading, footnote and link has a counterpart (same count)
- [ ] Footnote numbers, link targets, {placeholders} and image paths unchanged
- [ ] No untranslated headings or sentences (ar/fa: Latin script only in names, sources, URLs; well under 5% of text)
- [ ] Length within about 0.7-1.5x the source
- [ ] Glossary terms used consistently; no "addiction" wording from the avoid list
- [ ] Age guidance wording matches screen-time.yml plain texts for this locale
- [ ] Every safety sentence is there, as strong as in the source; no help-line number
- [ ] Examples, units and dates localized; no US-only references presented as universal
- [ ] fa: ی/ک, ZWNJ, Persian digits; ar/fa: Arabic punctuation, no HTML
- [ ] description 120-160 characters and imageAlt written in this language (see seo-geo)
- [ ] translation.status: machine, sourceHash from npm run content:hash
- [ ] npm run content:check has nothing about my file
```

Only a fluent person may set `translation.status: reviewed`. Agents never do.
