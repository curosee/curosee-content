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
| `session` | 1 | a and b | required | required | optional (5, 7 or 10 days) | required, no `choices` | optional |
| `challenge` | 3, each with a title (before, each day, after) | a and b, each with a `track` block | required | required | required, 10 days | required, with 2 or 3 `choices` | optional |
| `meeting` | 1 (the outline) | none | required (for parents of each age band) | none | none | required (the handout), no `choices` | optional |

A session also names at least one claim. A `track` block needs a tracker: it prints one box per tracker day. The
challenge sheet itself says where to stop for a one-week challenge; there is no field for it.

## Fields

The tables below are generated from the schemas by `npm run classroom:doc`; a test fails when they are out of date, so
they always match the schema. Limits are in characters unless they say words. "Required: no" means the field may be
left out. `{a,b}` is one row for two fields with the same rules. A pupil block's fields carry the block type in
brackets.

<!-- classroom:doc kit -->

| Field | Required | Type and limit | Notes |
| --- | --- | --- | --- |
| `translationKey` | yes | key |  |
| `kind` | yes | `session`, `challenge`, `meeting` | Decides the parts (Kinds and parts); same in every language |
| `order` | yes | whole number 0 to 999 |  |
| `status` | yes | `pilot`, `published` | pilot and published are both public; pilot prints "trial version" |
| `draft` | no | true or false | true in the French file hides the kit in every language; in another file, that language only |
| `draftReason` | no | text ≤ 200 |  |
| `minutes` | yes | whole number 20 to 60 |  |
| `updated` | yes | date YYYY-MM-DD |  |
| `sourceLocale` | yes | `fr` |  |
| `translation` | yes | object |  |
| `translation.status` | yes | `source`, `machine`, `reviewed` | Only a person sets reviewed |
| `translation.sourceHash` | no | 16 hex digits | Hash of the French file this translation was made from (npm run classroom:hash) |
| `translation.reviewedBy` | no | string ≤ 120 |  |
| `icon` | yes | a glyph key |  |
| `title` | yes | text ≤ 50 |  |
| `{bigIdea,skill}` | yes | text ≤ 120 |  |
| `description` | yes | text 120 to 160 | 120 to 160 characters, for search and cards |
| `claims` | no | list 0 to 12 of key | Claim ids in classroom.yml; at least one for a session |
| `programme` | no | list 0 to 6 of objects (below) | Programme lines for this language's countries |
| `programme[].place` | yes | text ≤ 80 |  |
| `programme[].text` | yes | text ≤ 240 |  |
| `programme[].url` | yes | https URL |  |
| `teacher` | yes | object |  |
| `teacher.goal` | yes | text ≤ 160 |  |
| `teacher.materials` | no | list 0 to 6 of text ≤ 80 |  |
| `teacher.parts` | yes | list 1 to 3 of objects (below) |  |
| `teacher.parts[].title` | no | text ≤ 50 | Needed when there is more than one part |
| `teacher.parts[].steps` | yes | list 3 to 7 of objects (below) |  |
| `teacher.parts[].steps[].minutes` | yes | whole number 1 to 60 |  |
| `teacher.parts[].steps[].title` | yes | text ≤ 50 |  |
| `teacher.parts[].steps[].do` | yes | text ≤ 320 |  |
| `teacher.parts[].steps[].read` | no | list 0 to 2 of key | Claim ids whose statement the teacher reads aloud, word for word (not counted in the teacher words) |
| `teacher.parts[].steps[].board` | no | text ≤ 120 | What the teacher writes on the board (pupils read it) |
| `teacher.parts[].steps[].{ask,listenFor}` | no | list 0 to 3 of text ≤ 120 |  |
| `teacher.parts[].steps[].keep` | no | true or false | This step must not be dropped |
| `teacher.parts[].steps[].move` | no | true or false | This step is the movement break |
| `teacher.levels` | yes | object | How to run it with ages 6 to 8 (a) and 9 to 12 (b); for a meeting, with their parents |
| `teacher.levels.{a,b}` | yes | text ≤ 240 |  |
| `teacher.watchFor` | yes | list 1 to 4 of text ≤ 160 |  |
| `teacher.why` | no | list 0 to 5 of objects (below) |  |
| `teacher.why[].text` | yes | text ≤ 320 |  |
| `teacher.why[].claim` | no | key |  |
| `pupil` | no | object | a: ages 6 to 8, b: ages 9 to 12 |
| `pupil.{a,b}` | yes | object |  |
| `pupil.{a,b}.title` | yes | text ≤ 50 |  |
| `pupil.{a,b}.blocks` | yes | list 2 to 6 of blocks (below) |  |
| `pupil.{a,b}.blocks[].id` (say) | yes | key, ≤ 40 | Same in every language |
| `pupil.{a,b}.blocks[].text` (say) | yes | text ≤ 200 | A short text or question to read |
| `pupil.{a,b}.blocks[].id` (fact) | yes | key, ≤ 40 | Same in every language |
| `pupil.{a,b}.blocks[].claim` (fact) | yes | key | Claim id in classroom.yml; its statement prints word for word |
| `pupil.{a,b}.blocks[].id` (draw) | yes | key, ≤ 40 | Same in every language |
| `pupil.{a,b}.blocks[].prompt` (draw) | yes | text ≤ 120 |  |
| `pupil.{a,b}.blocks[].size` (draw) | yes | `s`, `m`, `l` |  |
| `pupil.{a,b}.blocks[].id` (write) | yes | key, ≤ 40 | Same in every language |
| `pupil.{a,b}.blocks[].prompt` (write) | yes | text ≤ 120 |  |
| `pupil.{a,b}.blocks[].lines` (write) | yes | whole number 1 to 6 |  |
| `pupil.{a,b}.blocks[].id` (choose) | yes | key, ≤ 40 | Same in every language |
| `pupil.{a,b}.blocks[].prompt` (choose) | yes | text ≤ 120 |  |
| `pupil.{a,b}.blocks[].options` (choose) | yes | list 2 to 6 of objects (below) |  |
| `pupil.{a,b}.blocks[].options[].label` (choose) | yes | text ≤ 40 |  |
| `pupil.{a,b}.blocks[].options[].icon` (choose) | no | a glyph key |  |
| `pupil.{a,b}.blocks[].many` (choose) | no | true or false | Tick several (default: one) |
| `pupil.{a,b}.blocks[].id` (goal) | yes | key, ≤ 40 | Same in every language |
| `pupil.{a,b}.blocks[].prompt` (goal) | yes | text ≤ 120 |  |
| `pupil.{a,b}.blocks[].options` (goal) | no | list 0 to 4 of objects (below) |  |
| `pupil.{a,b}.blocks[].options[].label` (goal) | yes | text ≤ 40 |  |
| `pupil.{a,b}.blocks[].options[].icon` (goal) | no | a glyph key |  |
| `pupil.{a,b}.blocks[].lines` (goal) | yes | whole number 0 to 6 | 0 when the child only picks an option |
| `pupil.{a,b}.blocks[].id` (track) | yes | key, ≤ 40 | Same in every language |
| `pupil.{a,b}.blocks[].prompt` (track) | yes | text ≤ 120 |  |
| `poster` | no | object |  |
| `poster.headline` | yes | text ≤ 80 |  |
| `poster.lines` | no | list 0 to 3 of text ≤ 120 |  |
| `poster.writeIn` | no | whole number 0 to 6 | Blank lines for the class goal |
| `poster.claim` | no | key |  |
| `tracker` | no | object | A class total only, never a row per pupil |
| `tracker.title` | yes | text ≤ 50 |  |
| `tracker.unit` | yes | text ≤ 40 |  |
| `tracker.how` | yes | text ≤ 160 |  |
| `tracker.days` | yes | whole number 5 to 10 | 5, 7 or 10; 10 for a challenge |
| `family` | yes | object |  |
| `family.title` | yes | text ≤ 60 |  |
| `family.message` | yes | text ≤ 240 |  |
| `family.claim` | no | key |  |
| `family.together` | yes | object |  |
| `family.together.title` | yes | text ≤ 60 |  |
| `family.together.steps` | yes | list 2 to 4 of text ≤ 160 |  |
| `family.choices` | no | list 2 to 3 of text ≤ 120 | Challenge only: the family options |
| `family.slip` | no | text ≤ 160 | Return-slip sentence; never asks for hours, devices or rules |
| `family.related` | no | key | Slug of a printable: a /print/ or /printables/ page in ASSET_PAGES (scripts/lib/config.mjs) |
| `show` | no | list 0 to 8 of objects (below) |  |
| `show[].title` | yes | text ≤ 60 |  |
| `show[].text` | yes | text ≤ 240 |  |
| `show[].claim` | no | key |  |

<!-- /classroom:doc kit -->

### Teacher sheet

- `teacher.parts`: one part for a session or a meeting, three named parts for a challenge (before, each day, after).
  Each part has 3 to 7 steps.
- A step's `do` says what the teacher does and says. A step marked `keep` must not be dropped (the sheet marks it); the
  step marked `move` is the movement break.
- `read`: claims whose `statement` the teacher reads aloud. The sheet prints each statement word for word. A teacher
  never retypes a claim's figure in `do`: the claim goes in `read`. Each id must be in the kit's `claims`.
- `board`: one line the teacher writes on the board. Pupils read it, so it follows the rules of child text.
- `ask`: questions to ask; `listenFor`: answers to expect.
- `teacher.levels`: how to run the kit with ages 6 to 8 (`a`) and 9 to 12 (`b`); for a meeting, with their parents.
  In a class of several levels, say how to run both sheets in one room.
- `teacher.why`: the optional second page; a paragraph may name the claim it explains.

The steps of a session fit one page: at most **330 words** for step titles, `do`, `board`, `ask` and `listenFor`
together. Part titles and the statements in `read` are not counted. The safeguarding box is not a field: it comes from
`classroom.yml` and is printed on every teacher sheet.

### Pupil sheets

`pupil.a` is for ages 6 to 8 and `pupil.b` for ages 9 to 12. Each block has an `id`, the same in every language, and a
`type`:

| Type | Prints as |
| --- | --- |
| `say` | A short text or question to read |
| `fact` | The claim's `statement` from `classroom.yml`, word for word. With `poster.claim`, `family.claim`, `show[].claim` and `read`, the only way a health figure reaches a child or a family |
| `draw` | A frame to draw in, of size `s`, `m` or `l` |
| `write` | Full writing lines under the prompt |
| `choose` | Boxes to tick or pictures to circle; `many: true` lets the child tick several |
| `goal` | "My goal": pick an option or write my own on the lines. It needs options or lines, or both |
| `track` | One box per tracker day, numbered "Day 1…" (no week days). It needs a tracker |

An option `icon` is a glyph key (`CLASSROOM_GLYPHS` in `scripts/lib/classroom.mjs`); stickers are refused.

Word budgets, counted by `content:check`: level a at most **70 words**, level b at most **200 words**, title and every
block included. A `fact` counts the words of its statement in that language. Words are split on spaces, so a Persian
word joined by a zero-width non-joiner counts once, and punctuation alone is not a word.

### Poster, tracker, family sheet and pages to show

- `poster.writeIn`: blank lines on which the class writes its goal.
- `tracker`: one class total, never a row per pupil. `days` is 5, 7 or 10; a challenge has 10, and its sheet says where
  to stop for a one-week challenge.
- `family.together`: steps the child leads. `family.choices` exists only on a challenge, which needs 2 or 3 of them.
- `family.slip`: the return-slip sentence. It never asks for hours, devices or rules.
- `family.related`: a printable the family can use, by slug: a `/print/<slug>` or `/printables/<slug>` page listed in
  `ASSET_PAGES` in `scripts/lib/config.mjs` (for example `bedtime-chart-blank`). A new printable is added to that list
  first, in the same pull request as the app page.
- `show`: pages for a class with a projector. A page may print a claim, like the poster.

## Languages

- `index.fr.yml` has `translation: { status: source }`.
- Every other file has `translation: { status: machine, sourceHash: "…" }` and the same as the French file: `kind`,
  `status`, `tracker.days`, the `claims` list, the pupil block ids and types in the same order, and the claim of every
  `fact`, `read`, `poster`, `family`, `show` and `why` entry that names one.
- `sourceHash` is the French file's hash. After you bring a translation up to date with the French text, run
  `npm run classroom:hash -- <key> <locale>`. A translation whose `sourceHash` no longer matches is an error: change the
  translations in the same pull request as the French file.
- The hash covers every field but `translationKey`, `order`, `status`, `draft`, `updated`, `sourceLocale`,
  `translation` and `programme` (programme lines differ by country).
- A kit language needs `safeguarding` and `avoid` text in that language in `classroom.yml`, and a statement and a
  teacher note for each of its claims.
- Translation adapts, it does not transpose: local examples, programme lines of the reader's own country.

## `classroom.yml`

One file, with text per language inside. French is required in `statement`, `teacherNote`, `safeguarding` and `avoid`;
each other language is needed as soon as a kit exists in it. A claim counts in a language only when it has both a
`statement` and a `teacherNote` there.

<!-- classroom:doc guideline -->

| Field | Required | Type and limit | Notes |
| --- | --- | --- | --- |
| `schemaVersion` | yes | `1` |  |
| `id` | yes | `classroom` |  |
| `lastVerified` | no | date YYYY-MM-DD |  |
| `{reviewEvery,status}` | no | text ≤ 40 |  |
| `claims` | yes | list 1 to 80 of objects (below) |  |
| `claims[].id` | yes | key |  |
| `claims[].verdict` | yes | `solid`, `careful` | careful: print only the wording given here |
| `claims[].statement` | yes | object | The wording a child may read, word for word |
| `claims[].statement.{en,es,ar,fa,pt}` | no | text ≤ 200 |  |
| `claims[].statement.fr` | yes | text ≤ 200 |  |
| `claims[].teacherNote` | yes | object |  |
| `claims[].teacherNote.{en,es,ar,fa,pt}` | no | text ≤ 400 |  |
| `claims[].teacherNote.fr` | yes | text ≤ 400 |  |
| `claims[].sources` | yes | list 1 to 8 of objects (below) |  |
| `claims[].sources[].title` | yes | text ≤ 240 |  |
| `claims[].sources[].url` | yes | https URL |  |
| `claims[].sources[].opened` | yes | date YYYY-MM-DD | The day the source was opened again |
| `claims[].sources[].read` | yes | `full`, `abstract` |  |
| `safeguarding` | yes | object | The box on every teacher sheet, 1 to 4 paragraphs: no phone number |
| `safeguarding.{en,es,ar,fa,pt}` | no | list 1 to 4 of text ≤ 400 |  |
| `safeguarding.fr` | yes | list 1 to 4 of text ≤ 400 |  |
| `avoid` | yes | object | Words refused in pupil, poster, tracker, board and family text: the whole word and its regular forms; end an entry with * to refuse every longer word it starts |
| `avoid.{en,es,ar,fa,pt}` | no | list 1 to 100 of text ≤ 60 |  |
| `avoid.fr` | yes | list 1 to 100 of text ≤ 60 |  |
| `links` | no | object |  |
| `links.{en,fr,es,ar,fa,pt}` | no | list 0 to 12 of objects (below) |  |
| `links.{en,fr,es,ar,fa,pt}[].name` | yes | text ≤ 80 |  |
| `links.{en,fr,es,ar,fa,pt}[].url` | yes | https URL |  |
| `links.{en,fr,es,ar,fa,pt}[].text` | yes | text ≤ 160 |  |

<!-- /classroom:doc guideline -->

```yaml
schemaVersion: 1
id: classroom
lastVerified: "2026-12-14"
claims:
  - id: sleep-need                  # used by kits
    verdict: solid                  # careful: print only this wording
    statement:                      # the wording a child may read, per language
      fr: Les enfants de 6 à 12 ans ont besoin d’environ 9 à 12 heures de sommeil.
      en: Children aged 6 to 12 need about 9 to 12 hours of sleep.
    teacherNote:                    # shown to teachers with the sources
      fr: …
      en: …
    sources:
      - title: Paruthi et al. 2016, AASM consensus statement
        url: https://doi.org/10.5664/jcsm.5866
        opened: "2026-12-14"        # the day it was opened again
        read: full                  # full or abstract
safeguarding:                       # the box on every teacher sheet, no phone number
  fr: [ … ]
avoid:                              # words refused in child and family text
  fr: ['addict*', détox, dépendance]
links:                              # optional: good material by others, on the teachers' page
  fr:
    - { name: …, url: https://…, text: … }
```

### How `avoid` entries match

- An entry matches a whole word and its regular forms: plural, feminine and verb endings ("accro" refuses "accros"),
  after an elision ("addiction" refuses "l'addiction"), whatever the case and the accents ("detox" refuses "Détox").
- It does not match a longer ordinary word: "accro" lets "Accrochez le suivi au tableau" pass.
- An entry that ends in `*` matches every word it starts: `addict*` refuses "addiction", "addictif" and "addictive".
  Quote it in YAML (`'addict*'`). A `*` anywhere else is refused.
- An entry of several words matches them in a row ("temps d'écran").
- In Arabic, the match ignores tashkeel and tatweel, reads أ إ آ as ا, and allows the prefixes و ف ب ل ك ال and their
  combinations: `إدمان` refuses "الإدمان", "بالإدمان" and "لإدمان". In Persian, a zero-width non-joiner before an
  ending does not hide the word ("اعتیاد‌ها").

## What `content:check` refuses

- Anything the schema refuses, and a part the kind does not have.
- `family.choices` on a session or a meeting; a `family.related` slug that is not a known printable.
- A kit without `index.fr.yml`; a translation that differs from the French file in a way listed under
  [Languages](#languages), or with a missing or old `sourceHash`.
- A kit language without a safeguarding box or an avoid list in `classroom.yml`.
- A pupil sheet over its word budget; session steps over 330 words.
- A claim id that is not in `classroom.yml`, or has no statement and teacher note in the kit's language; a `fact`,
  `read`, `poster.claim`, `family.claim`, `show[].claim` or `why` claim that is not in the kit's `claims`.
- Anywhere in a kit or in `classroom.yml`: an invisible format character (zero-width space, soft hyphen, word joiner,
  byte order mark, direction marks and controls) or a blank-looking letter (Hangul fillers, blank Braille). A zero-width
  non-joiner is allowed in Persian only. Also a word that mixes Latin letters with Cyrillic or Greek ones.
- In text children or families read (title, big idea, board lines, pupil sheets, poster, tracker, family sheet, pages
  to show):
  - a number followed by an hour or minute word, in any of the five languages, in digits (Latin, Arabic-Indic,
    Persian or full-width) or in words, with spaces or hyphens and at most one word between: "10 heures", "two hours",
    "two-hour", "deux bonnes heures", "dix-sept heures", "un quart d'heure", "۹ ساعت", "۲ تا ساعت", "دو ساعته",
    "ثلاث ساعات", "ساعتين", "20h30";
  - a question that asks for hours or a clock time: "Combien d'heures…", "How many hours…", "What time…",
    "¿Cuántas horas…", "كم ساعة", "چند ساعت"; and a question that asks for an amount of time or minutes ("How long…",
    "Combien de temps…", "How much screen time…") when the same sentence is about screens, devices, sleep or bedtime.
    "How long can you stand like a tree?" passes. The teacher's `ask` lines are checked for this too;
  - a word from `avoid`;
  - any number from `content/guidelines/crisis-resources.yml`, and any run of 7 digits or more, whatever separates them
    (spaces, dots, dashes, slashes, commas);
  - a number of 2 to 6 digits within two words after a call word ("Appelle le 15 tout de suite", "call 911",
    "téléphone au 17", "اتصل بالرقم ١٥") or before a Persian dial phrase ("زنگ بزن", "را بگیر").
  - Single digits in a row are a count, not a number ("Jouez à 1, 2, 3, soleil"), unless there are 7 or more or a
    call word comes with them.
- Anywhere else: a digit run that looks like a phone number; a number from `crisis-resources.yml` (in teacher text a
  3-digit one followed by a word, as in "117 études", is a count, unless "le", "au", "call" or another call word comes
  before it); a number after a call word ("appelez", "call", "llama", "اتصل", "تماس") or before a Persian dial phrase
  ("را بگیر"). In claims and the safeguarding box, also 8 or more digits in a row with any separators, as the app
  refuses them.
- On a pupil sheet: a gap to fill in (`___`, `‗‗‗`, `＿＿＿`, `_ _ _`, `.....`, `……`, `…...`).
- Typography by language, as for pocket aids (typographic quotes, French non-breaking spaces, Arabic and Persian
  punctuation and digits).
- Matching first applies NFKC, so full-width digits and letters count, and reads each invisible character both as
  nothing and as a space.
- A kit whose French file is not a draft without a review record `docs/classroom/reviews/<key>.md` that is a file and
  holds a passing Sources row and a passing Safety row whose Text is the French file's current hash
  ([standard.md](standard.md#review-record)). The error prints the hash expected.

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
    - Une boîte opaque percée pour la main, un pot collé au fond, des pompons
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
          board: Ça m’aide à dormir. Ça ne m’aide pas.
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
          do: Lisez le fait à voix haute. Demandez aux élèves pourquoi le corps a besoin de dormir. Revenez à la colonne « ça m’aide ».
          read: [sleep-need]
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
          do: Montrez la boîte. Chaque matin, un pompon à chacun, lâché dans la boîte, main fermée. Dans le pot si l’on a essayé la veille, à côté sinon, et ce n’est pas raté. On compte seulement le pot.
  levels:
    a: Lisez tout à voix haute. Les élèves entourent et dessinent. Le suivi se fait avec des pompons, en classe entière.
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
  unit: pompons
  how: Chaque matin, un pompon à chacun, lâché dans la boîte. Dans le pot si l’on a essayé la veille, à côté sinon. On écrit le total du pot.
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
  related: bedtime-chart-blank
```
