# CuroSee content

Articles, pages, guidelines, offline activities and printable card content for [curosee.com](https://curosee.com),
in English, French, Spanish, Arabic and Persian.

- **Written and checked by** AI agents (via pull requests); people can edit too (via Sveltia CMS on `editor.curosee.com`).
- **Published by** the CuroSee app, which reads this repository at build time. Merging to `main` does not publish; the app's **Deploy to Production** workflow does ([docs/DEPLOY_TRIGGER.md](docs/DEPLOY_TRIGGER.md)).
- **The article program** (editorial line, roles, the list of 100): [docs/editorial/playbook.md](docs/editorial/playbook.md).
- **Rules** for everything else: [AGENTS.md](AGENTS.md) and `.claude/skills/`.
- **Courses are not here.** They live in [curosee/digital-wellbeing-courses](https://github.com/curosee/digital-wellbeing-courses), with their own standard, format and playbook (`docs/` there). This repository links to them (`/courses/<slug>`) and holds the guidelines they share with the articles (`content/guidelines/`).

## Layout

```
content/
  articles/<key>/index.<locale>.md   # key = translationKey = URL slug (ASCII kebab-case)
  pages/<key>/index.<locale>.md      # about, privacy, terms, cookie, legal-notice
  authors/<key>/index.<locale>.md
  guidelines/                        # sources of truth (e.g. screen-time.yml) with citations
  activities/<id>/index.<locale>.md  # offline activity catalog (frontmatter only, see below)
  pocket-aids/                       # printable card sets
  classroom/<key>/index.<locale>.yml # classroom kits for teachers (see below)
  taxonomies/categories.yml          # category key -> label per locale
  taxonomies/materials.yml           # activity materials: labels per locale + safety flags
  missing-locales.yml                # translations known to be missing (per collection and key)
  redirects.generated.json           # old WordPress / old SPA URLs -> new paths (read by the app)
media/
  articles/<key>/…                   # images, WebP, ≤ 1 MB each (target ≤ 400 KB, ≤ 2000 px)
  pages/<key>/…
data/activities.json                 # generated activity data the app imports (npm run activities:build)
schema/                              # JSON Schemas generated from scripts/lib/schema.mjs and activities-schema.mjs
scripts/                             # migration and validation tooling
```

Locales: `en`, `fr`, `es`, `ar`, `fa`, `pt` (RTL: `ar`, `fa`; `pt` is Brazilian Portuguese, style sheet `docs/editorial/pt-style.md`). A missing locale file means "not translated yet"; it must be
listed in `content/missing-locales.yml` until the translation exists, or `content:check` fails.

### Frontmatter

Every Markdown file starts with YAML frontmatter. The schemas are strict (unknown keys fail) and live in
`scripts/lib/schema.mjs`; JSON Schema copies are in `schema/` (`npm run schema:build`). Article example:

```yaml
translationKey: social-media-and-body-image # == folder name
title: Screens and self-esteem in children
description: 120–160 characters, a standalone answer-style summary
date: "2023-08-02"            # first published (same in every locale)
updated: "2025-08-29"         # optional, last reviewed in this locale
author: curosee-team          # content/authors/<key>
category: screen-exposure     # content/taxonomies/categories.yml
tags: [sleep]                 # optional, curated English keys
image: /media/articles/<key>/cover.webp
imageAlt: Child looking at a tablet at night   # required when image is set
imageCredit: Annie Spratt / Unsplash           # optional
faq: [{ q: …, a: … }]         # optional
seo: { title: …, noindex: false }              # optional
sourceLocale: fr              # which locale file is the original
translation: { status: source | machine | reviewed, sourceHash: 0123456789abcdef }
draft: true                   # drafts are not published
draftReason: why it is a draft (required when draft is true)
aliases: [/articles/old-slug] # old paths that redirect here
legacy: { wpId: 10, wpUrl: … } # migration provenance
```

- YAML is read with the **core schema**: dates stay strings. App loaders must do the same
  (gray-matter: `engines: { yaml: (s) => yaml.load(s, { schema: yaml.CORE_SCHEMA }) }`).
- `translation.sourceHash` is `scripts/lib/hash.mjs` applied to the source-locale body when the translation was made;
  `content:check` warns when the source changed since.
- Body: GitHub-flavoured Markdown. Citations are footnotes (`text[^1]` … `[^1]: Author (year). Title. https://doi.org/…`).
  Internal links are locale-agnostic paths (`/articles/<key>`, `/pages/<key>`, `/courses/…`, `/tools/…`); the app adds
  the locale. Images are `/media/…` paths to files in this repository (no hotlinking).
- Security (the app renders this content and anyone can open a PR): URL fields (`authors.sameAs`, `legacy.wpUrl`) are
  `https://` only. Markdown links may use `https:`, `mailto:`, `tel:`, site paths and `#anchors`; any other scheme
  (`http:`, `javascript:`, `data:`, …) and protocol-relative `//host` links are errors, even in drafts. No raw HTML:
  the allowlist (`ALLOWED_HTML_TAGS` in `scripts/lib/config.mjs`) is empty, script-capable HTML fails even in drafts.
  Media are WebP/AVIF/JPEG/PNG/GIF; SVG is rejected (by extension and by file content). The app should still render
  Markdown with raw HTML disabled.

### Redirects

`content/redirects.generated.json` lists `{ scope, from, to, status, target?, source }` entries:

- `scope: "app"`: paths on curosee.com, locale-agnostic. Match `from` with or without a `/<locale>` prefix and with or
  without a trailing slash; prefix `to` with the request locale (default `en`).
- `scope: "cms-host"`: paths on the retired `cms.curosee.com`; `to` is an absolute `https://curosee.com/…` URL (the schema
  rejects other hosts, so a redirect cannot point off-site).
- `status: 410` has `to: null`. A trailing `*` in `from` matches the rest of the path; exact entries win.
- `target` names the content entry (`{ collection, key }`) so the app can follow later slug changes.

## Offline activities

60 screen-free family activities (visuals.md §4.3, PRN-09) drive the printable card decks, the "offline next step" on
tool results, lessons and articles, and the activity generator.

- **Files:** `content/activities/<id>/index.<locale>.md`, frontmatter only. Every locale is required (no
  `missing-locales.yml` entries). Schema: `scripts/lib/activities-schema.mjs` (strict zod) →
  `schema/activity.frontmatter.schema.json`.
- **Translated fields:** `title` (≤ 60), `summary` (30-180), `steps` (3-6, ≤ 220 each), `offlineNudge` (≤ 140; the only
  field that may mention screens or phones, to put them away), `safetyNote` (≤ 220, present in every locale or none).
- **Shared fields** (identical in every locale; `content:check` fails on drift): `ageBands` (`0-2`, `3-5`, `6-8`,
  `9-12`, `13-17`), `durationMin`/`durationMax` (minutes), `setting` (`indoor`/`outdoor`/`both`), `season` (`any` or
  `spring`/`summer`/`autumn`/`winter`, by the family's own climate), `occasions` (`rainy-day`, `bedtime`, `dinner`,
  `car`, `weekend`, `morning`, `after-school`, `waiting`), `energy`, `who`, `prep`, `supervision`, `skills` (≤ 4),
  `materials` (keys of `content/taxonomies/materials.yml`), `hazards`, `glyph` (pictogram), `pairsWith` (screen-time
  categories the activity replaces: `social`, `video`, `gaming`, `browsing`).
- **Safety rules (errors):** ages `0-2` only with materials marked `under3: true` and `supervision: active`, and never with
  `heat`/`sharp` hazards; any hazard needs a `safetyNote` and `supervision: active`; sharp materials need the `sharp` hazard
  and food materials the `food-allergy` hazard. No open flames. Materials are common household items only: add new ones
  to `materials.yml` with their flags and 5 labels.
- **Language rules:** no screen words outside `offlineNudge`, no alcohol or pork in any locale, Persian ی/ک (errors);
  Persian digits, Arabic punctuation and French non-breaking spaces (warnings).
- **Catalog balance:** each age band needs ≥ 12 activities (error); indoor/outdoor, occasions and seasonal counts are
  warnings. `content:check` prints the facet counts.
- **Translations:** `translation.sourceHash` covers the translated fields of the source file. After editing the source,
  update the translations, then `npm run activities:hash -- --write <id>`.
- **App data:** `npm run activities:build` writes `data/activities.json` (sorted by id, no timestamps, published only;
  `glyphAvailable: false` marks pictograms not drawn yet). CI fails when it is out of date.

### Pocket aids

Printable card sets (printables PR-15): `content/pocket-aids/<key>/index.<locale>.yml`, one YAML file per locale, every
locale required (a deck prints as a whole, there is no English fallback). Schema: `pocketAidSetSchema` in
`scripts/lib/pocket-aids.mjs` (JSON Schema copy: `schema/pocket-aid-set.schema.json`).
The app (printables, TASK-038) reads these YAML files directly; there is no generated data file. Each card side
(`front`, `back`) is at most 120 characters so body text stays at 12 pt or more on a 95 × 65 mm card in every locale.

```yaml
translationKey: calm-limit-setter # == folder name
code: P1                          # P = parent, S = self, H = supporter, T = teacher (persona); unique across sets
persona: parent                   # parent | self | supporter | teacher (movement breaks for a class)
icon: glyph-phone-basket          # cover icon, a glyph/sticker name from the app's illustration set
title: "Calm limits"              # ≤ 40 characters
description: "…"                  # set cover text and page description, 120–160 characters (hard limit 160)
updated: "2026-12-10"
sourceLocale: en
translation:
  status: source                  # translations: machine | reviewed, plus sourceHash
cards:                            # exactly 8 (one A4 or Letter sheet, 2 × 4)
  - id: p1-01                     # <code in lower case>-<01…08>, in order; the set is the containing file
    icon: glyph-phone-basket
    ageBands: ["3-5", "6-9"]      # 3-5 | 6-9 | 10-12 | 13-17 | adults (age of the child, holder or loved one)
    title: "Time’s up"            # ≤ 30 characters
    front: "…"                    # what to say or notice, ≤ 120 characters
    back: "…"                     # one concrete action, ≤ 120 characters
```

- All text is one line of plain text (no Markdown, HTML, links or line breaks); it is printed as is.
- `code`, `persona`, icons and age bands must match the source locale; `front` and `back` must be translated.
- Typography is checked per locale: typographic quotes, French non-breaking spaces, Arabic and Persian punctuation,
  Persian letters and digits (`ی ک ۰-۹`), no Latin letters in `ar`/`fa`, no manual direction marks, and the
  glossary's wording to avoid.
- After updating a translation to match a changed source, run `npm run pocket-aids:hash -- <key> <locale…>`;
  `content:check` warns while a translation's `sourceHash` is stale.

### Classroom kits

Print-and-go kits for teachers of pupils aged 6 to 12 (a session, a class challenge or a parents' meeting):
`content/classroom/<key>/index.<locale>.yml`, one YAML file per language, French first. Other languages are added when
written; kits are not listed in `missing-locales.yml`. Claims, the safeguarding box and the words to avoid are in
`content/guidelines/classroom.yml`. Schema: `classroomKitSchema` and `classroomGuidelineSchema` in
`scripts/lib/classroom.mjs` (JSON Schema copies: `schema/classroom.schema.json`, `schema/classroom-guideline.schema.json`).

- Format, field by field, with an example: [docs/classroom/format.md](docs/classroom/format.md).
- Rules for writers and checkers, roles, review records: [docs/classroom/standard.md](docs/classroom/standard.md).
- What a person must still check, by language (every kit was written and checked by AI agents only):
  [docs/classroom/person-checks.md](docs/classroom/person-checks.md).
- `content:check` enforces the parts by kind, word budgets, claims, matching translations and a review record in
  `docs/classroom/reviews/<key>.md`, with passing Sources and Safety rows for the current French text, for every kit
  that is not a draft. It refuses invisible characters, and in what children and families read: hour and minute
  figures, questions about hours, words to avoid, help-line and phone numbers.
- After updating a translation to match the French file, run `npm run classroom:hash -- <key> <locale…>`.

## Commands

```bash
npm ci
npm run content:check     # schema, locales, links, images, media budget, forbidden residue (CI on every PR)
npm test                  # tooling tests
npm run schema:build      # regenerate schema/*.schema.json after editing scripts/lib/schema.mjs, crisis.mjs, pocket-aids.mjs, classroom.mjs or activities-schema.mjs
npm run help:build        # rewrite the "help lines by country" section of content/pages/help/ from crisis-resources.yml
npm run activities:build  # regenerate data/activities.json after editing content/activities or materials.yml
npm run content:hash -- <key>   # print the sourceHash for translations and the Text for review records
npm run activities:hash   # print (or --write) translation sourceHash values for activities
npm run pocket-aids:hash -- <set> [locale…]   # record the source hash in up-to-date pocket-aid translations
npm run classroom:hash -- <kit> [locale…]     # record the French hash in up-to-date kit translations; print record hashes
npm run classroom:doc                         # rewrite the field tables of docs/classroom/format.md from the schemas
```

`content:check` errors on: schema violations, missing locale files not listed in `missing-locales.yml`, broken internal
links or images, hotlinked images, media over 1 MB, SVG files, non-https/unsafe link schemes and script-capable HTML (also
in drafts), and, in published (non-draft) files, AI/markup residue such as
`chat.openai.com` links, `REF [^n^]` placeholders, control characters, raw HTML, WordPress block markup, literal `**`
asterisks, quote/backtick-only lines and source entries cut off after an opening quote. In drafts the residue is a
warning. It warns (no failure) on citation template placeholders such as `[Titre de l’article]` and on redirects whose
target is a draft in every locale.

It checks `docs/editorial/plan.csv` against the articles (`scripts/lib/editorial.mjs`): unique questions, every published
article listed, and for new and rewritten articles a passed review record, sources and a link to a tool, course or printable. Length
outside the format is a warning.

It also validates `content/guidelines/crisis-resources.yml` (schema and cross-checks in `scripts/lib/crisis.mjs`) and
fails when the generated help-line section of `content/pages/help/` is out of date with it: edit the YAML, then run
`npm run help:build`. Only entries with `status: verified` are ever rendered.

## WordPress migration (one-off, December 2026)

Articles and the About page were migrated from the WordPress-backed cache tables of the app database with
`scripts/migrate/` (`npm run migrate:export` then `npm run migrate:wordpress`; needs the local Supabase container).
The migration cleaned ChatGPT paste residue, turned `REF [^n^]` markers into footnotes, downloaded the referenced images
(originals, converted to WebP), and wrote the first `content/redirects.generated.json`. Per-article details are in
`scripts/migrate/report.json`, under the old article keys. Do not re-run the migration: since then the articles have been
rewritten, renamed to short English slugs or deleted, and the redirects edited to match.

When you rename an article, add its old path to `aliases` in every locale and change the redirects that target it. When
you delete one, send its old paths to the closest article that stays, in one hop, with a rule whose `source` is
`editorial-merge`.

## License

Content © CuroSee, all rights reserved unless stated otherwise. Printable materials may be printed and shared
free of charge for personal, family and classroom use. For items marked "CuroSee classroom licence", teachers and
school staff also have the rights in the [CuroSee classroom licence](https://curosee.com/pages/classroom-licence)
(source: `content/pages/classroom-licence/`, French text is the reference). Tooling in `scripts/` is MIT licensed.
