---
name: classroom-authoring
description: How to write, check or translate a CuroSee classroom kit (content/classroom/<key>/index.<locale>.yml) for teachers of pupils aged 6 to 12 - the format, the parts by kind, the claims rule, word budgets, words to avoid, the safeguarding box, the roles and steps, and the review record. Use before writing, checking, translating or editing a kit or content/guidelines/classroom.yml.
---

# Classroom authoring

Two pages hold everything. Read them first, then work from the checklist below.

- **What to write:** [docs/classroom/standard.md](../../../docs/classroom/standard.md): the promise, the "always" and
  "never" rules, claims, words to avoid, text for ages 6 to 8 and 9 to 12, help lines, programme lines, status, the
  roles and steps, the review record.
- **How the file looks:** [docs/classroom/format.md](../../../docs/classroom/format.md): every field and limit, the
  parts by kind, pupil block types, `classroom.yml`, and a full example kit in French.

`npm run content:check` enforces the format and the rules a script can see. Passing it is the floor, not the review.

## Your role

You have one role per kit: claims editor, writer, source checker, safety checker, classroom checker, translator or
language checker. Never check a kit you wrote or translated.

## Checklist: writer (French)

1. Branch from `main`: `content/classroom-<key>`. Remember: a merge that touches `content/**` on `main` is a
   publication.
2. Copy the example from `format.md`. Set `kind`, `status: pilot`, `sourceLocale: fr`,
   `translation: { status: source }`, today's `updated`.
3. One big idea, one skill. Steps: a story or picture, then a thinking task; a two-minute movement break
   (`move: true`); the goal the child chooses; the class tracker. Mark with `keep: true` what must not be dropped.
4. Health facts only as claim ids from `classroom.yml` (`fact`, `poster.claim`, `family.claim`). No number with hours
   or minutes in child or family text. A claim you need is missing? Ask the claims editor; do not write it yourself.
5. Level a (6 to 8): read aloud, pictures, at most 70 words. Level b (9 to 12): at most 200 words, choices and reasons.
   No gap to fill in. No "you must".
6. Teacher sheet: what to do and say, questions with expected answers, `levels` (for a meeting: with parents of each
   age band), `watchFor` (a disclosure: listen, then
   the school's procedure). Session steps at most 330 words.
7. Family sheet: one message, one activity the child leads, an optional slip that asks for no hours, devices or rules.
8. Programme lines: quoted wording and the address of the page it was read on, "supports", never "aligned with".
   Leave out any you could not open.
9. Never: fear, ranking, prizes, a pupil's hours or devices said aloud, the child made responsible for the family, an
   hour limit, a help-line number, the words in `avoid`.
10. Start `docs/classroom/reviews/<key>.md` from the template in `standard.md`; fill Brief and your Writer row.
11. `npm run content:check && npm test`.

## Checklist: checkers

- **Source checker:** every claim used is in `claims`, its sources open and say what the statement says; teacher text
  about a claim stays within its sources; programme quotes match the programme page.
- **Safety checker:** go through the "never" list of `standard.md` line by line, then the safeguarding box and
  `watchFor`. A "no" on safety is final after two rounds.
- **Classroom checker:** read as a CP and as a CM2 teacher. Can I run this tomorrow with 22 pupils, paper and a board,
  in the minutes given? Is each level readable by its age?
- Write your verdict in the record with the hash from `npm run classroom:hash -- <key>`. Problems go under Problems,
  one entry per point: the sentence, why, what to write instead.

## Checklist: translator and language checker

- Copy the French file to `index.<locale>.yml`. Keep `kind`, block ids, block types and order, and the claim of each
  `fact`. Translate and adapt: local examples, the reader's country first, "Day 1…" not week days, programme lines of
  that country (or none).
- Every claim used needs a `statement` and a `teacherNote` in your language in `classroom.yml`, and the language needs a
  `safeguarding` box and an `avoid` list there. Missing? Ask the claims editor.
- Set `translation: { status: machine, sourceHash: "" }`, then `npm run classroom:hash -- <key> <locale>`.
- Typography: as in `.claude/skills/content-translation/SKILL.md` (quotes, French non-breaking spaces, Persian ی ک and
  ۰-۹, no direction marks).
- Never set `reviewed`: only a fluent person does.
- The language checker is a different agent, on a different model from the translator, and writes the "Language xx"
  row.

## Checklist: claims editor

- Each claim: `id`, `verdict` (`solid` or `careful`), `statement` (the words a child may read) and `teacherNote` per
  language, `sources` opened again today with `opened` and `read`. Only claims from the report's list of what we may
  tell children; never an hour limit.
- `safeguarding` per language: the school's procedure and designated person, listen, do not question, do not promise
  secrecy. No phone number.
- `avoid` per language: at least the words of `standard.md` → Words to avoid.
