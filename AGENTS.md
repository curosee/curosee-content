# AGENTS.md

Rules for AI agents (and humans) working in **curosee/curosee-content**: the articles, pages, guidelines, offline activities and printable card content of [curosee.com](https://curosee.com), in `en`, `fr`, `es`, `ar`, `fa`, `pt` (RTL: `ar`, `fa`; `pt` is Brazilian Portuguese).

The app reads this repo when it is built, so **merging does not publish: a production deploy does** (`docs/editorial/playbook.md` → Publishing). Nothing on GitHub protects `main`, so these rules are the protection: follow them even when nothing technically stops you.

## Read first

| When you... | Read |
|---|---|
| have a role in the article program (writer, checker, translator...) | your section of `docs/editorial/playbook.md`, nothing else first |
| take over the program | `docs/editorial/playbook.md` → Taking over from zero |
| write or edit any text | `docs/editorial/editorial-line.md`, then `.claude/skills/content-writing/SKILL.md` |
| translate or update a locale file | `.claude/skills/content-translation/SKILL.md` |
| set titles, descriptions, slugs, links | `.claude/skills/seo-geo/SKILL.md` |
| work on a course | the course repo `curosee/digital-wellbeing-courses`: its `docs/standard.md`, `docs/format.md`, `docs/playbook.md` and `docs/rubric.md`. What this repo adds: `.claude/skills/course-authoring/SKILL.md` |
| write, check or translate a classroom kit (`content/classroom/`) | `docs/classroom/standard.md`, then `.claude/skills/classroom-authoring/SKILL.md` |
| state any age-based screen guidance | `content/guidelines/screen-time.yml` |
| mention help lines or emergencies | `content/guidelines/crisis-resources.yml` |
| choose a term in any locale | `content/guidelines/glossary.yml` |
| are a person who wants to review | `docs/human-review.md` |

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
| `faq` | translated | optional, visible on the page; usually left out |
| `seo` | translated | optional `{ title, noindex }` |
| `sourceLocale` | same | which file is the original |
| `translation` | translated | `{ status: source\|machine\|reviewed, sourceHash }`, tooling-managed |
| `draft` | same | `true` hides the piece in every locale |
| `aliases` | same | old paths that redirect here |
| `legacy` | per file | migration provenance (optional, informational; a translation may omit it) |

Do not add fields in content PRs. Schema changes go through the tooling owner (`scripts/`) and the app loader together, and the CMS config in `editor/public/config.yml` in the same PR: any change to a schema in `scripts/lib/` (fields, required, lengths, patterns, options) needs the matching change there. `cd editor && npm ci && npm run check` compares the two, and the `editor` CI job fails when they differ. See `docs/cms-editor.md`.

**Offline activities** (`content/activities/<id>/index.<locale>.md`) use their own frontmatter-only model: translated
`title`, `summary`, `steps`, `offlineNudge`, `safetyNote`; shared facets (age bands, setting, season, occasions,
materials from `content/taxonomies/materials.yml`, hazards, pictogram). Every locale is required. After any change run
`npm run activities:build` and commit `data/activities.json` (the app imports it). Child-safety rules are enforced by
`content:check` (README → "Offline activities"); treat them as a floor, not a substitute for judgment.

The body of an article takes one of five formats: `docs/editorial/editorial-line.md`.

**Courses are not in this repo.** They live in `curosee/digital-wellbeing-courses` and follow that repo's own standard, format and playbook. This repo links to them (`/courses/<slug>`) and holds the guidelines they must agree with: `screen-time.yml`, `crisis-resources.yml` and the help wording.

## Workflow for agents

1. **Branch** from `main`: `content/<topic>`, `i18n/<locale>-<key>`, `fix/<topic>`, `docs/<topic>`. One topic per branch.
2. **Edit** only what the task needs.
3. **Verify:** `npm run content:format` (the editor's YAML style, so later editor saves change no formatting), then `npm run content:check` and `npm test` pass, and every link and source you added was opened.
4. **Commit** with a conventional message (`content: write <slug>`, `i18n(fa): <slug>`, `fix: correct WHO year in <slug>`).
5. **Open a PR to `main`:** what changed and why, languages, anything you could not verify.
6. **Never** push to `main`, merge work that only its author has checked, force-push someone else's branch, or commit secrets, personal data or real children's details.

## Who approves

The owner decided on 2026-12-11 that **agents approve everything, health and safety included. No person has to sign off.** In exchange:

- The writer, the source checker and the safety checker of an article are different agents. Sensitive articles get a second, independent safety check.
- A "no" on safety or sources is final. After two rounds the article stays unpublished.
- Every new article leaves a record in `docs/editorial/reviews/`, tied to the exact text that was checked, or `content:check` fails.
- The lead agent merges, once every check has passed. Since 2027-01-02 `main` requires one approval (a human editor cannot merge their own change alone); agents work under the owner's account, an organization admin, and merge with `gh pr merge --squash --admin`, never before `content:check` is green.

**Still the owner's:** the legal pages (`privacy`, `terms`, `cookie`, `legal-notice`; their `[PLACEHOLDERS]` stay), and publishing the About and help pages.

## Translation status

- `source`: the original. One file per key.
- `machine`: translated by an agent, checked by another. Agents only ever set this. It can be published.
- `reviewed`: a fluent **person** compared it with the source. Only a person sets this. Never claim it, on the page or in the file.
- **Stale:** its `sourceHash` no longer matches the source (`npm run content:hash -- <key>`). Update it in the same PR as the source.

A piece is public when `draft` is not `true`; then every language file present is public.

## Red lines

- No invented facts, statistics, citations, quotes, people, experts or credentials. No claim that a person or an expert reviewed a text.
- No diagnosis, medication or supplement advice; no fear framing; no shaming of children or parents.
- No help-line or emergency number typed into an article (wording: `docs/editorial/help-wording.md`). Numbers live in `crisis-resources.yml` only.
- No sexual image of a child copied, ever, and no advice that leads a parent to do it.
- A site that refuses automated reading is left alone: no retry, no posing as a browser.
- No third-party hotlinked images; no tracking pixels or scripts in Markdown.
- No real children's names, photos, schools or locations.

## Repo map

```
AGENTS.md / CLAUDE.md        agent rules (CLAUDE.md imports this file)
.claude/skills/              content-writing, content-translation, seo-geo, course-authoring (a pointer to the course repo), classroom-authoring
content/articles|pages|authors|activities|pocket-aids|taxonomies/
content/guidelines/          screen-time.yml, crisis-resources.yml, glossary.yml (sources of truth)
media/                       images (WebP, ≤ 1 MB)
docs/editorial/              the article program: editorial-line.md, playbook.md, help-wording.md, plan.csv, reviews/
docs/                        human-review.md, editorial-policy.md, cms-editor.md
scripts/                     migration and validation tooling (content:check)
editor/                      Sveltia CMS for editor.curosee.com (config.yml mirrors scripts/lib schemas)
```
