# Classroom kit format

The file format of a classroom kit, field by field. The rules for what goes in the fields are in
[standard.md](standard.md). The schema itself is `classroomKitSchema` in `scripts/lib/classroom.mjs`
(JSON Schema copy: `schema/classroom.schema.json`); the app reads the same files and mirrors it. If this page and the
schema disagree, the schema wins: fix this page.

A kit is a set of printed sheets for one lesson, challenge or meeting, for teachers of pupils aged 6 to 12. It needs no
pupil device, no projector and no account.

## Layout

```text
content/classroom/<key>/index.<locale>.yml     one kit, one file per language
content/guidelines/classroom.yml               claims, safeguarding box, words to avoid, outside links
docs/classroom/reviews/<key>.md                the kit's review record
```

- `<key>` is English kebab-case (`my-sleep`). It is the URL slug in every language (`/classroom/my-sleep`) and is
  never renamed.
- French comes first: `index.fr.yml` is the source. Other languages are added when they are written. A kit does not need
  every language and is not listed in `content/missing-locales.yml`. The app never shows French text in another
  language: a page in a language without the kit lists the languages that have it.
- All text is one line of plain text: no line breaks, Markdown, HTML or links. The template sets type size and spacing.
- The schema is strict: an unknown key fails.

## Kinds and parts

The kind decides which parts a kit has. A part the kind does not have is refused.

| Kind | `teacher.parts` | `pupil` | `teacher.levels` | `poster` | `tracker` | `family` | `show` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `session` | 1 | a and b | required | required | optional (5, 7 or 10 days) | required | optional |
| `challenge` | 3, each with a title (before, each day, after) | a and b, each with a `track` block | required | required | required, 10 days | required, with 2 or 3 `choices` | optional |
| `meeting` | 1 (the outline) | none | required (for parents of each age band) | none | none | required (the handout) | optional |

A session also names at least one claim. A `track` block needs a tracker: it prints one box per tracker day. The
challenge sheet itself says where to stop for a one-week challenge; there is no field for it.

## Fields

Limits are in characters unless they say words. "List 0 to 6" means the field may be left out.

| Field | Type and limit | Notes |
| --- | --- | --- |
| `translationKey` | key | Equals the folder name |
| `kind` | `session`, `challenge` or `meeting` | Same in every language |
| `order` | whole number 0 to 999 | Order on the teachers' page |
| `status` | `pilot` or `published` | Both are public. `pilot` prints "trial version" on every sheet ([standard](standard.md#status)) |
| `draft` | true or false, optional | `true` in the French file hides the kit in every language; in another file, that language only. Nothing else hides it |
| `draftReason` | ≤ 200, optional | Why it is a draft |
| `minutes` | 20 to 60 | Length of the session, or of the challenge's first session |
| `updated` | date `YYYY-MM-DD` | Printed as month and year in every sheet's footer |
| `sourceLocale` | `fr` | Kits are written in French first |
| `translation` | `{ status: source }` in French; `{ status: machine, sourceHash }` in a translation | Only a person sets `reviewed` (with `reviewedBy`, ≤ 120) |
| `icon` | a glyph key | The `glyph-*` icons of pocket aids, no stickers (`CLASSROOM_GLYPHS` in `scripts/lib/classroom.mjs`) |
| `title` | ≤ 50 | |
| `bigIdea` | ≤ 120, one sentence | Printed on the poster: children read it |
| `skill` | ≤ 120 | |
| `description` | 120 to 160 | For search and cards |
| `claims` | list of 0 to 12 claim ids | Ids in `classroom.yml`. At least one for a session |
| `programme` | list 0 to 6 of `{ place ≤ 80, text ≤ 240, url }` | Programme lines for this language's countries. `text` quotes the programme; `url` (https) is the page it was read on |
| `teacher` | object | Below |
| `pupil` | `{ a, b }` | Below. `a`: ages 6 to 8, `b`: ages 9 to 12 |
| `poster` | `{ headline ≤ 80, lines?, writeIn?, claim? }` | `lines`: 0 to 3, each ≤ 120. `writeIn`: 0 to 6 blank lines for the class goal |
| `tracker` | `{ title ≤ 50, unit ≤ 40, how ≤ 160, days }` | `days`: 5, 7 or 10. A class total only, never a row per pupil |
| `family` | object | Below |
| `show` | list 0 to 8 of `{ title ≤ 60, text ≤ 240 }` | Pages for a class with a projector |

### Teacher sheet

| Field | Type and limit | Notes |
| --- | --- | --- |
| `teacher.goal` | ≤ 160 | |
| `teacher.materials` | list 0 to 6, each ≤ 80 | |
| `teacher.parts` | list, by kind | Each part: `title` (≤ 50, needed when there is more than one part) and `steps` (3 to 7) |
| step `minutes` | 1 to 60 | |
| step `title` | ≤ 50 | |
| step `do` | ≤ 320 | What the teacher does and says |
| step `ask` | list 0 to 3, each ≤ 120 | Questions to ask |
| step `listenFor` | list 0 to 3, each ≤ 120 | Answers to expect |
| step `keep` | true, optional | This step must not be dropped (marked on the sheet) |
| step `move` | true, optional | This step is the movement break |
| `teacher.levels` | `{ a ≤ 240, b ≤ 240 }` | How to run it with ages 6 to 8 and 9 to 12 (for a meeting: with their parents). Required for every kind |
| `teacher.watchFor` | list 1 to 4, each ≤ 160 | |
| `teacher.why` | list 0 to 5 of `{ text ≤ 320, claim? }` | The optional second page |

The steps of a session fit one page: at most 330 words for part titles, step titles, `do`, `ask` and `listenFor`
together. The safeguarding box is not a field: it comes from `classroom.yml` and is printed on every teacher sheet.

### Pupil sheets

`pupil.a` and `pupil.b` each have a `title` (≤ 50) and 2 to 6 `blocks`. Each block has an `id` (kebab-case, ≤ 40, the
same in every language) and a `type`:

| Type | Fields | Prints as |
| --- | --- | --- |
| `say` | `text` ≤ 200 | A short text or question to read |
| `fact` | `claim` | The claim's `statement` from `classroom.yml`, word for word. The only way a health figure reaches a pupil sheet |
| `draw` | `prompt` ≤ 120, `size` (`s`, `m`, `l`) | A frame to draw in |
| `write` | `prompt`, `lines` (1 to 6) | Full writing lines under the prompt |
| `choose` | `prompt`, `options` (2 to 6: `label` ≤ 40, optional glyph `icon`), `many` (optional, true: tick several) | Boxes to tick or pictures to circle |
| `goal` | `prompt`, `options` (0 to 4, as above), `lines` (0 to 6); options or lines, or both | "My goal": pick one or write my own |
| `track` | `prompt` | One box per tracker day, numbered "Day 1…" (no week days) |

Word budgets, counted by `content:check`: level a at most **70 words**, level b at most **200 words**, title and every
block included. A `fact` counts the words of its statement in that language. Words are split on spaces, so a Persian
word joined by a zero-width non-joiner counts once, and punctuation alone is not a word.

### Family sheet

| Field | Type and limit | Notes |
| --- | --- | --- |
| `family.title` | ≤ 60 | |
| `family.message` | ≤ 240 | One message |
| `family.claim` | claim id, optional | Prints that claim's statement under the message |
| `family.together` | `{ title ≤ 60, steps }` | 2 to 4 steps, each ≤ 160, that the child leads |
| `family.choices` | list 2 to 3, each ≤ 120 | Required for a challenge: the family options |
| `family.slip` | ≤ 160, optional | Return-slip sentence. Never asks for hours, devices or rules |
| `family.related` | key, optional | Slug of a library printable |

## Languages

- `index.fr.yml` has `translation: { status: source }`.
- Every other file has the same `kind`, the same pupil block ids and types in the same order (and the same claim in
  each `fact`), and `translation: { status: machine, sourceHash: "…" }`.
- `sourceHash` is the French file's hash. After you bring a translation up to date with the French text, run
  `npm run classroom:hash -- <key> <locale>`. A translation whose `sourceHash` no longer matches is an error: change the
  translations in the same pull request as the French file.
- The hash covers every field but `translationKey`, `order`, `status`, `draft`, `updated`, `sourceLocale`,
  `translation` and `programme` (programme lines differ by country).
- Translation adapts, it does not transpose: local examples, programme lines of the reader's own country.

## `classroom.yml`

One file, with text per language inside. French is required in `statement`, `teacherNote`, `safeguarding` and `avoid`;
each other language is needed as soon as a kit exists in it. A claim counts in a language only when it has both a
`statement` and a `teacherNote` there.

```yaml
schemaVersion: 1
id: classroom
lastVerified: "2026-12-14"        # optional, like reviewEvery and status (each ≤ 40)
claims:                             # 1 to 80
  - id: sleep-need                  # kebab-case, used by kits
    verdict: solid                  # solid | careful (careful: print only this wording)
    statement:                      # the wording a child may read, ≤ 200, per language
      fr: Les enfants de 6 à 12 ans ont besoin d’environ 9 à 12 heures de sommeil.
      en: Children aged 6 to 12 need about 9 to 12 hours of sleep.
    teacherNote:                    # ≤ 400, per language, shown to teachers with the sources
      fr: …
      en: …
    sources:                        # 1 to 8; title ≤ 240
      - title: Paruthi et al. 2016, AASM consensus statement
        url: https://doi.org/10.5664/jcsm.5866
        opened: "2026-12-14"        # the day it was opened again
        read: full                  # full | abstract
safeguarding:                       # the box on every teacher sheet: 1 to 4 paragraphs ≤ 400, no phone number
  fr: [ … ]
avoid:                              # words refused in child and family text: 1 to 100, each ≤ 60
  fr: [addict, détox, dépendance]
links:                              # optional: good material by others, on the teachers' page; 0 to 12
  fr:
    - { name: …, url: https://…, text: … }
```

A word in `avoid` also refuses every longer word it starts: `addict` refuses "addiction" and "addictif". Case does not
matter.

## What `content:check` refuses

- Anything the schema refuses, and a part the kind does not have.
- A kit without `index.fr.yml`; a translation of another kind, with other blocks, or with a missing or old `sourceHash`.
- A pupil sheet over its word budget; session steps over 330 words.
- A claim id that is not in `classroom.yml`, or has no statement in the kit's language; a `fact`, `poster.claim`,
  `family.claim` or `why` claim that is not in the kit's `claims`.
- In text children or families read (title, big idea, pupil sheets, poster, tracker, family sheet, pages to show): a
  number followed by an hour or minute word ("10 heures", "two hours", "۹ ساعت", "20h30"), in any of the five languages
  and with Latin, Arabic-Indic or Persian digits; a word from `avoid`.
- Anywhere in a kit or in `classroom.yml`: a digit run that looks like a phone number, or any number listed in
  `content/guidelines/crisis-resources.yml` (a 3-digit one followed by a word, as in "117 studies", is a count). In
  claims and the safeguarding box, also 8 or more digits in a row with any separators, as the app refuses them.
- A goal block with neither options nor lines.
- On a pupil sheet: a gap to fill in (`___`, `.....`).
- Typography by language, as for pocket aids (typographic quotes, French non-breaking spaces, Arabic and Persian
  punctuation and digits, no direction marks).
- A kit whose French file is not a draft, without `docs/classroom/reviews/<key>.md`.

## Example: a session in French

This is the session used by the tests (`scripts/test-fixtures/classroom/content/classroom/my-sleep/index.fr.yml`). It
passes every check. It is an example of the format, not a checked kit. It has no programme line: a programme line
needs the address of the page its wording was read on.

```yaml
translationKey: my-sleep
kind: session
order: 1
status: pilot
draft: false
minutes: 40
updated: "2026-12-14"
sourceLocale: fr
translation:
  status: source
icon: glyph-sleep
title: Mon sommeil
bigIdea: Le sommeil m’aide à être en forme, et je peux choisir une habitude du soir qui m’aide à dormir.
skill: Repérer ce qui aide à s’endormir et choisir une habitude du soir à essayer.
description: Une séance de 40 minutes pour le CP au CM2 sur le sommeil, avec une fiche élève à deux niveaux, une affiche, un suivi de classe et une fiche famille.
claims: [sleep-need, screens-in-bedroom]
teacher:
  goal: Chaque élève repère ce qui l’aide à s’endormir et choisit une habitude du soir à essayer pendant cinq jours.
  materials:
    - La fiche élève, une par élève, au niveau choisi
    - Une boîte et des jetons pour le suivi de la classe
  parts:
    - steps:
        - minutes: 5
          title: La nuit de Léo
          do: Racontez l’histoire de Léo, qui a du mal à se lever ce matin. Il a regardé une vidéo dans son lit et s’est endormi tard. Demandez ce qui s’est passé.
          ask:
            - Pourquoi Léo est-il si fatigué ce matin ?
          listenFor:
            - Il s’est couché tard.
            - Il avait un écran dans son lit.
          keep: true
        - minutes: 10
          title: Ce qui aide à dormir
          do: Au tableau, faites deux colonnes, « ça m’aide à dormir » et « ça ne m’aide pas ». Les élèves proposent des idées. Notez tout, sans juger.
          ask:
            - Qu’est-ce qui t’aide à t’endormir ?
            - Qu’est-ce qui te réveille ou t’empêche de dormir ?
          listenFor:
            - Une histoire, un câlin, le noir, le calme.
            - Le bruit, la lumière, un écran, la peur.
        - minutes: 2
          title: Pause mouvement
          do: Tout le monde se lève. On s’étire comme au réveil, puis on bâille comme le soir. Deux fois, lentement.
          move: true
        - minutes: 8
          title: Le fait du jour
          do: Lisez le fait de la fiche élève. Demandez aux élèves pourquoi le corps a besoin de dormir. Revenez à la colonne « ça m’aide ».
          ask:
            - À quoi sert le sommeil, à ton avis ?
          listenFor:
            - À se reposer, à grandir, à bien apprendre.
        - minutes: 10
          title: Mon objectif
          do: Chaque élève choisit une habitude du soir et la dessine ou l’écrit sur sa fiche. Personne ne dit ses heures ou ses écrans à voix haute.
          keep: true
        - minutes: 5
          title: Le suivi de la classe
          do: Montrez la boîte. Chaque matin, un élève qui a tenu son objectif peut y mettre un jeton, sans dire son nom. On compte seulement le total de la classe.
  levels:
    a: Lisez tout à voix haute. Les élèves entourent et dessinent. Le suivi se fait avec des jetons, en classe entière.
    b: Les élèves lisent seuls la fiche et écrivent deux idées. Ils peuvent comparer leurs idées par deux avant de choisir.
  watchFor:
    - Un élève qui parle de nuits difficiles ou de peurs. Écoutez, puis suivez la procédure de l’école.
    - Ne demandez jamais à un élève ses heures de coucher ou ses écrans devant la classe.
  why:
    - text: Les enfants de cet âge ont besoin de beaucoup de sommeil. Le fait du jour vient de la liste des faits vérifiés.
      claim: sleep-need
    - text: Choisir soi-même un objectif et le suivre aide plus que d’apprendre des dangers. C’est pour cela que la séance finit par un choix.
pupil:
  a:
    title: Mon sommeil
    blocks:
      - id: question
        type: say
        text: Qu’est-ce qui m’aide à bien dormir ?
      - id: fact
        type: fact
        claim: sleep-need
      - id: helps
        type: choose
        prompt: Entoure ce qui t’aide à dormir.
        options:
          - { label: Une histoire, icon: glyph-book }
          - { label: Un câlin }
          - { label: Le noir et le calme, icon: glyph-sleep }
        many: true
      - id: my-goal
        type: goal
        prompt: Mon objectif pour le soir
        options:
          - { label: Je lis une histoire, icon: glyph-book }
          - { label: L’écran dort hors de ma chambre, icon: glyph-phone-basket }
        lines: 1
      - id: draw
        type: draw
        prompt: Dessine ta chambre prête pour la nuit.
        size: m
  b:
    title: Mon sommeil, mon choix
    blocks:
      - id: question
        type: say
        text: Le soir, certaines choses nous aident à nous endormir et d’autres nous gardent éveillés. Lesquelles ?
      - id: fact
        type: fact
        claim: sleep-need
      - id: fact-bedroom
        type: fact
        claim: screens-in-bedroom
      - id: ideas
        type: write
        prompt: Écris deux choses qui t’aident à t’endormir.
        lines: 3
      - id: my-goal
        type: goal
        prompt: Choisis une habitude du soir à essayer.
        options:
          - { label: Je lis avant de dormir }
          - { label: L’écran dort hors de ma chambre }
          - { label: Je prépare mes affaires avant le coucher }
        lines: 2
      - id: track
        type: track
        prompt: Chaque matin, coche la case si tu as tenu ton objectif.
poster:
  headline: Bien dormir, ça se choisit
  lines:
    - Notre classe choisit une habitude du soir.
  writeIn: 3
  claim: sleep-need
tracker:
  title: Notre habitude du soir
  unit: jetons
  how: Chaque matin, les élèves qui ont tenu leur objectif mettent un jeton dans la boîte. On écrit le total de la classe.
  days: 5
family:
  title: Un soir pour bien dormir
  message: Aujourd’hui, votre enfant a choisi en classe une habitude du soir pour bien dormir. Demandez-lui de vous la présenter.
  claim: sleep-need
  together:
    title: À faire ensemble
    steps:
      - Votre enfant vous montre l’habitude qu’il ou elle a choisie.
      - Vous cherchez ensemble ce qui peut l’aider le soir.
      - Le matin, votre enfant vous dit comment s’est passée la nuit.
  slip: Nous avons parlé ensemble de l’habitude du soir.
  related: bedtime-chart
```
