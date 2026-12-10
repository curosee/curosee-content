# AGENTS.md

Rules for AI agents (and humans) working in **curosee/curosee-content**: the articles, pages, guidelines, offline activities and printable card content of [curosee.com](https://curosee.com), in `en`, `fr`, `es`, `ar`, `fa` (RTL: `ar`, `fa`).

The app reads this repo at build time. **Merging to `main` publishes.** The GitHub plan has no branch protection, so these rules are the protection: follow them even when nothing technically stops you.

## Read first

| When you... | Read |
|---|---|
| write or edit any content | `.claude/skills/content-writing/SKILL.md` |
| translate or update a locale file | `.claude/skills/content-translation/SKILL.md` |
| set titles, descriptions, slugs, FAQ, links | `.claude/skills/seo-geo/SKILL.md` |
| work on a course (repo curosee/digital-wellbeing-courses) | `.claude/skills/course-authoring/SKILL.md` |
| state any age-based screen guidance | `content/guidelines/screen-time.yml` |
| mention help lines or emergencies | `content/guidelines/crisis-resources.yml` |
| choose a term in any locale | `content/guidelines/glossary.yml` |
| review a PR as a human | `docs/human-review.md` |

The skills are plain Markdown; agents without skill support read them directly.

## Content model (summary)

Layout: `content/<type>/<key>/index.<locale>.md`, where `<key>` is the `translationKey` and the URL slug (ASCII kebab-case, never renamed casually). Media: `media/<type>/<key>/*.webp`. A missing locale file means "not translated yet".

Frontmatter per locale file. The authoritative definition is the strict zod schema enforced by `npm run content:check` (it implements the design in the app's launch review, `cms.md` §3.2). Unknown keys fail.

| Field | Per locale? | Notes |
|---|---|---|
| `translationKey` | same | equals the folder name |
| `title` | translated | H1; see seo-geo |
| `description` | translated | 120-160 chars, standalone answer |
| `date` | same | first published |
| `updated` | translated | last substantive review in this locale |
| `author` | same | key of `content/authors/<key>` |
| `category` | same | enum key; labels in `content/taxonomies/` |
| `tags` | same | curated English keys |
| `image` / `imageAlt` | same / translated | alt required when image is set |
| `faq` | translated | optional, visible on page, FAQPage JSON-LD |
| `seo` | translated | optional `{ title, noindex }` |
| `sourceLocale` | same | which file is the original |
| `translation` | translated | `{ status: source\|machine\|reviewed, sourceHash }`, tooling-managed |
| `draft` | same | `true` hides the piece in every locale |
| `aliases` | same | old paths that redirect here |
| `legacy` | per file | migration provenance (optional, informational; a translation may omit it) |

Do not add fields in content PRs. Schema changes go through the tooling owner (`scripts/`) and the app loader together, and the CMS config in `editor/public/config.yml` in the same PR: any change to a schema in `scripts/lib/` (fields, required, lengths, patterns, options) needs the matching change there. `cd editor && npm ci && npm run check` compares the two, and the `editor` CI job fails when they differ. See `docs/cms-editor.md`.

**Offline activities** (`content/activities/<id>/index.<locale>.md`) use their own frontmatter-only model: translated
`title`, `summary`, `steps`, `offlineNudge`, `safetyNote`; shared facets (age bands, setting, season, occasions,
materials from `content/taxonomies/materials.yml`, hazards, pictogram). All 5 locales are required. After any change run
`npm run activities:build` and commit `data/activities.json` (the app imports it). Child-safety rules are enforced by
`content:check` (README → "Offline activities"); treat them as a floor, not a substitute for judgment.

Body conventions (articles): answer-first paragraph, `## Key takeaways`, question H2s, `## Try this offline` with a printable suggestion, `## When to get help` where relevant, footnote sources, health disclaimer. Details in `content-writing`; localized heading strings in `glossary.yml` → `headings`.

## Workflow for agents

1. **Branch** from `main`: `content/<key>` (new or edited piece), `i18n/<locale>-<key>` (translation), `fix/<topic>`, `docs/<topic>`. One topic per branch.
2. **Edit** only what the task needs. Don't edit another piece "while you're there" without saying so in the PR.
3. **Verify** before committing:
   - every link and DOI opened, and the cited title, authors and year match;
   - age guidance matches `screen-time.yml`; help lines come from `crisis-resources.yml`;
   - no AI residue (see `content-writing`);
   - `npm run content:check` passes. If the command doesn't exist yet in your checkout, say so in the PR and check the frontmatter by hand.
4. **Commit** with a conventional message (`content: add screen-time-before-bed`, `i18n(fa): screen-time-before-bed`, `fix: correct WHO citation in ...`).
5. **Open a PR to `main`** with: what changed and why, sources you opened, translation status per locale, printable catalog IDs suggested, the skill checklist(s) ticked, and anything you could not verify.
6. **Never** push to `main`, merge your own PR, force-push someone else's branch, or commit secrets, personal data or real children's details.

## Translation status rules

- `source`: the original. Exactly one file per key.
- `machine`: AI or tool translation, not checked by a person. Agents only ever set this.
- `reviewed`: a fluent human checked it against the source. Only a human sets this, and records their name or handle in the PR.
- A translation is **stale** when its `sourceHash` no longer matches the source body. Update stale translations in the same PR as the source change, or list them in the PR as follow-up.
- **Publishing:** a piece is published when `draft: false`; then every locale file present is public.
  - General pieces may publish with `machine` translations.
  - Health and safety pieces (sleep, mental health, crisis, bullying, abuse, age guidance) need the source and each published locale `reviewed`. Until then, leave that locale file out, unless the owner has approved `machine` for that piece (write it in the PR).
  - Legal pages (`privacy`, `terms`, `cookie`, `legal-notice`) always need human review; `[PLACEHOLDERS]` stay until the owner fills them.

## Review expectations

Every PR gets an independent review before merge (an agent reviewer and, where listed below, a human).

**Agent reviewers check:** schema and `content:check`, the skill checklists, that every citation resolves and matches, guideline and help-line consistency, residue, links and alt text, RTL rendering notes for `ar`/`fa`.

**Humans must review** (see `docs/human-review.md`):
- any new or rewritten health/safety piece before `draft: false`;
- translations moving to `reviewed`;
- legal pages and the About page;
- changes to `content/guidelines/*.yml` (screen time, crisis resources, glossary);
- anything an agent flagged as "could not verify".

## Red lines

- No invented facts, statistics, citations, quotes, testimonials, experts or credentials.
- No diagnosis, medication or supplement advice; no fear framing; no shaming of children or parents.
- No unverified phone numbers; no single country's help line shown as universal.
- No third-party hotlinked images; no tracking pixels or scripts in Markdown.
- No real children's names, photos, schools or locations.

## Repo map

```
AGENTS.md / CLAUDE.md        agent rules (CLAUDE.md imports this file)
.claude/skills/              content-writing, content-translation, seo-geo, course-authoring
content/articles|pages|authors|activities|pocket-aids|taxonomies/
content/guidelines/          screen-time.yml, crisis-resources.yml, glossary.yml (sources of truth)
media/                       images (WebP, ≤ 1 MB)
docs/                        human-review.md, editorial-policy.md, cms-editor.md
scripts/                     migration and validation tooling (content:check)
editor/                      Sveltia CMS for editor.curosee.com (config.yml mirrors scripts/lib schemas)
```
