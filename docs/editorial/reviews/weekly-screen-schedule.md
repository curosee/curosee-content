# weekly-screen-schedule

## Brief

- **Question:** screen time schedule for kids
- **Format:** kit, 300-600 words
- **The moment:** Two children, one tablet. Your seven-year-old says her brother had it longer yesterday, he says he didn't, and you honestly can't remember. The answer to "can I?" has started to depend on who asks loudest and how tired you are
- **The one idea:** A schedule decides _when_ once a week, so nobody has to decide _whether_ fifty times a day. Put the screen-free blocks in first (sleep, meals, school mornings, homework, one family stretch at the weekend); the screen slots are what's left, and they are the same every week
- **Our view:** Keep the same plan for four weeks before changing anything. The weekend gets its own column, planned too, not a free-for-all. Adults get a row. Homework on a screen is a different kind of time from fun screens: mark it apart. We give no number of hours from age 5: the slots decide it
- **Shape:** the link first ("Open the planner, pick the 'School days' template"), then how to use it in three moves (fixed blocks, screen slots, print for the fridge), then "the day it flops": a sick day, a rainy holiday, cousins visiting. One rule: move a slot, don't add one
- **Only CuroSee:** `/tools/family-scheduler`. What it really does (read in `messages/en.json` → `toolFamilyScheduler`): up to 6 people, each slot marked "Screens OK", "Limited" (short or shared use) or "Screen-free"; ready-made templates "School days", "Screens off in the evening", "Screen-free meals"; a "Whole family" view where the stricter plan shows; "Our rules in words"; Print. Saved on the device only. Describe only these features
- **Start from:**
  - [Australian 24-Hour Movement Guidelines for Children and Young People, 5 to 17 (Department of Health, 2019), brochure hosted by WHO](https://extranet.who.int/ncdccs/Data/AUS_B13_brochure-24hr-guidelines-5-17yrs.pdf) (full text read): the guidelines give "a picture of what a day ... should look like" to help families "build daily routines"; "Sedentary recreational screen time should be limited to 2 hours per day. This does not include screen-based activities for educational uses"; for those not meeting them, "a progressive adjustment" is recommended. If the 2-hour figure appears, name Australia and 2019
  - `content/guidelines/screen-time.yml` (lastVerified 2026-12-10): WHO, the AAP and the French commission give no daily number from age 5; Canada (2016), Australia (2019), Sweden (2024) and Spain's AEP (2025) do. Under 5, only WHO's figures, attributed; no screen slots in a plan for a child under 2 (WHO 2019: not recommended)
  - [French Ministry of Solidarity, "Écrans : des risques pour la santé physique et mentale des enfants"](https://solidarites.gouv.fr/enfants-et-ecrans-des-risques-sanitaires-reels-un-accompagnement-necessaire) (updated 31 March 2026): "Écrans au quotidien : les bonnes pratiques": avoid screens on waking, at meals and in the evening before sleep. These are the blocks to colour first
- **Don't repeat:**
  - `content/articles/family-screen-rules/index.en.md`: the five decisions, the 20-minute family meeting, slips, two homes. Link once for writing the rules
  - `content/articles/screen-time-by-age/index.en.md`: how much is too much. Link, no table of hours here
  - `content/articles/family-digital-detox-plan/index.en.md`: the phone-free hour challenge. `content/articles/ramadan-with-fewer-screens/index.en.md`: a Ramadan month. `content/articles/bedtime-by-age/index.en.md`: sleep times
  - Wave 3: `screens-before-school` owns the morning (one line), `bedtime-routine-chart` the evening routine printable, `screen-time-advice-by-country` the comparison of countries' limits (one figure at most, attributed), `should-kids-earn-screen-time` earning screen time
- **Sensitive:** no. Traps: a schedule is not a dose: no hours of ours from 5, and no plan with screen slots for a baby. In two homes, adults share the plan with each other; the child is never the messenger. A child with ADHD or autism may need a different plan: one sentence, no advice (row `screen-rules-child-with-adhd` owns it)
- **Languages:** en
- **Offline step (proposed, unique in the wave; not a jar, which `bored-kids-without-screens` uses):** "The paper clock": for children who can't read a timetable yet, draw a clock on a paper plate, colour today's screen slot on its face, and pin it beside the real clock, so your child checks for themselves instead of asking. 15 minutes, ages 4 to 8, a paper plate and felt pens (draw the hands; no pins or fasteners if a child under 3 is around)

## Sources

| Source                                                                                                                                                                              | What was read                | Supports                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [CuroSee app, messages/en.json → toolFamilyScheduler; src/lib/family-scheduler.ts](https://www.curosee.com/en/tools/family-scheduler)                                               | source code, 11 Dec 2026     | About 10 minutes; up to 6 people, Adult/Child; nickname enough; "Start from a template" → "School days" (weekdays: Screen-free before 16:00 and from 20:00, Limited 16:00-20:00; weekend: Screens OK 08:00-21:00, otherwise Screen-free); "Limited" = "Short or shared use only"; "Whole family": "Where plans differ, the stricter one shows"; "Our rules in words", written from the weekday plan; Print; "Saved on this device only". No feature named that is not there (no notes field in the UI, hence "write 'homework' on the paper") |
| [French government, solidarites.gouv.fr (updated 31 Mar 2026)](https://solidarites.gouv.fr/enfants-et-ecrans-des-risques-sanitaires-reels-un-accompagnement-necessaire)             | page, 11 Dec 2026            | "avoid screens on waking, at meals and in the evening before sleep" ("Éviter les écrans en mangeant", "le soir au moins 1 h avant l'endormissement", "au réveil")                                                                                                                                                                                                                                                                                                                                                                             |
| [Australian 24-Hour Movement Guidelines 5-17, brochure for parents and educators, hosted by WHO](https://extranet.who.int/ncdccs/Data/AUS_B13_brochure-24hr-guidelines-5-17yrs.pdf) | full text (PDF), 11 Dec 2026 | "Sedentary recreational screen time should be limited to 2 hours per day. This does not include screen-based activities for educational uses." Year 2019 from content/guidelines/screen-time.yml (au-2019; the brochure carries no date)                                                                                                                                                                                                                                                                                                      |
| [WHO press release, 24 Apr 2019](https://www.who.int/news/item/24-04-2019-to-grow-up-healthy-children-need-to-sit-less-and-play-more)                                               | page, 11 Dec 2026            | Under 1: "Screen time is not recommended"; 1-year-olds: "not recommended" → no screen slots under 2                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| content/guidelines/screen-time.yml (lastVerified 2026-12-10)                                                                                                                        | file                         | No hour figure of ours from 5; Australia (2019) shown as one country's figure, attributed                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

## Problems

- Safety/quality, round 1: Safety: no problem found. No hours of ours from age 5 ("the slots decide"); Australia's figure with its name and year; no screen slots under 2, WHO (2019). The paper clock has drawn hands, and no pins or fasteners with a child under 3 around. Two homes: the adults share the plan, the child never carries messages. ADHD or autism: one sentence, no advice.
- Safety/quality, round 1: Quality: a kit as it should be: the link in the first paragraph, three moves, a day-it-flops section with one rule ("move a slot, don't add one"), and the four-week view. Features described are the planner's own. 57-word answer; description 147.
- Safety/quality, round 1: Quality, not blocking: the brief asks for one link to `screen-time-by-age` for how much, and there is none. A parent of a 3-year-old picks a template that leaves the weekend "Screens OK". Add to move 2: "For how much at each age, see [screen time by age](/articles/screen-time-by-age)."
  - writer-3e: Not changed: the article passed and the advisor's rulings don't touch this.
- Safety/quality, round 1: Quality, not blocking: tic (punchline last line): "Before that, you are changing it because of one hard day." End on the step: "Change the plan itself only after four weeks, not after one hard day."
  - writer-3e: Not changed: the article passed and the advisor's rulings don't touch this.
- Safety/quality, round 1: Quality, not blocking: "The paper clock" here and "The shadow clock" in `blue-light-glasses-for-children` (same wave) have nearly the same name. Title is 61 characters: fine.
  - writer-3e: Fixed, advisor's ruling: renamed "The plate planner".
- Safety/quality, round 1: Sameness and overlap, between `screens-before-school` and `weekly-screen-schedule`: both walk the parent through the planner's "School days" template ("already marks weekday mornings 'Screen-free'" / "It marks weekday mornings, school hours and late evenings 'Screen-free'"), and both quote the same French ministry line (avoid screens on waking). The kit owns the planner: in `screens-before-school`, keep step 5 to one sentence and link the kit (draft, same wave).
  - writer-3e: Fixed, per the advisor's ruling: the French line (avoid screens on waking, at meals and before sleep) and its footnote are cut from this article; footnotes renumbered. The solidarites.gouv.fr row under Sources is no longer cited here.
- Sources, round 1: KEEP: every planner fact checked in the app source today: "About 10 minutes"; up to 6 people, Adult or Child, "A nickname is enough"; "Start from a template" > "School days": weekdays screen-free before 16:00 and from 20:00, Limited 16:00-20:00; weekend Screens OK 08:00-21:00, otherwise screen-free ("mostly Screens OK" holds); "Limited" = "Short or shared use only"; "Whole family": "Where plans differ, the stricter one shows"; "Our rules in words", "Written from the weekday plan"; Print; "Saved on this device only".
- Sources, round 1: KEEP: solidarites.gouv.fr (updated 31 March 2026): avoid screens when eating, on waking, and in the evening at least 1 hour before falling asleep. Australian brochure (PDF opened): "Sedentary recreational screen time should be limited to 2 hours per day. This does not include screen-based activities for educational uses"; 2019 and current per screen-time.yml (au-2019). WHO press release 24 April 2019: under 1, "Screen time is not recommended"; 1-year-olds, sedentary screen time "not recommended". No hour figure of ours from 5.
- Sources, round 2: KEEP: the French government line and its footnote are gone, and the footnotes are renumbered correctly (Australia is [^1], WHO is [^2], both still used). Only the offline step's name changed otherwise.
- Safety/quality, round 2: the ministry line is cut (footnotes renumbered correctly) and the offline step is now "The plate planner"; same steps, no pins under 3. No hour figure added. No new problem. Pass.

### Language ar (language-ar-4, round 1)

None. Safety: no screen slots under 2, with WHO (2019) "لا توصي"; Australia (2019) kept as one country's figure, 2 hours a day, not counting schoolwork; no hours of ours from 5 ("الفترات هي التي تقرّر"); no pins or fasteners with a child under 3 around ("إطلاقًا"); in two homes the child never carries messages ("أبدًا"). Facts: ten minutes, up to six people, four weeks, 15 minutes, ages 4 to 8, the two footnotes and the three links all match. Every planner label is the app's own ar string (messages/ar.json, toolFamilyScheduler: "ابدأ من قالب", "أيام المدرسة", "بلا شاشات", "محدود", "الشاشات مسموحة", "العائلة كلها", "قواعدنا بالكلمات", "طباعة"), and the link text "مخطط وقت الشاشة للعائلة" is the tool's title. Title 45 characters, description 141; sourceHash 3dfec685aa5c6a84 is the source's; status machine. Arabic punctuation, Western digits, plural أنتم. Adaptations accepted: "Rain all holiday" → "مطر أو حرّ يمنع الخروج طوال العطلة" keeps the point (weather keeps the children in) for readers where heat does that more than rain; "Cousins" → "الأقارب" is the same situation (several children at once).

Optional: "ويكفي اسم الدلع" → "ويكفي اسم مستعار" ("اسم الدلع" is colloquial; "يكفي اسم مستعار" is the planner's own wording in messages/ar.json).

### Language es (language-es-5, round 1)

Pass. Safety compared word by word: under 2 no screen slots, OMS (2019) does not recommend screen time at that age; from 5 no hours of ours, Australia (2019) named as one country's figure, 2 horas, sin contar las tareas escolares; the plate clock with hands drawn, not pinned, and no pins or fasteners at all with a child under 3 around; two homes, the child never carries messages; TDAH or autismo with the people who support the child. Facts: up to six people, ten minutes, four weeks, 15 minutos, de 4 a 8 años, every link and footnotes 1-2 match. Planner labels checked against messages/es.json: "Empezar con una plantilla", "Días de colegio", "Sin pantallas", "Limitado", "Con pantallas", "Toda la familia", "Nuestras normas en palabras", "Imprimir" all match. Glossary: OMS, pantallas de ocio, tiempo de pantalla. Frontmatter: sourceHash 3dfec685aa5c6a84 matches, status machine, title 58 characters, description 158. Language: reads as written in Spanish; ¿ correct.

- Optional: title "...en familia y plantilla gratis" → "...en familia, con plantilla gratis" (same meaning as "with a free template", 60 characters).
  - translator-es-5: Applied in spirit: "Horario semanal de pantallas en familia, con plantilla gratis" is 61 characters, so the title is "Horario semanal de pantallas familiar, con plantilla gratis" (59).
- Optional (neutral Spanish): "chinchetas ni encuadernadores" are Spain words; a Latin American parent may not recognise them in a safety line. "no uses alfileres, chinchetas ni broches de ningún tipo" is clearer everywhere. "rotuladores" → "rotuladores o marcadores".
  - translator-es-5: Applied: "no uses alfileres, chinchetas ni broches de ningún tipo", "no sujetas con un broche", "rotuladores o marcadores".

### Language es (language-es-5, round 2)

Pass. Diff read: title "Horario semanal de pantallas familiar, con plantilla gratis" (59 characters, meaning kept); the under-3 line now "no uses alfileres, chinchetas ni broches de ningún tipo" (still "none at all"), "no sujetas con un broche", "rotuladores o marcadores". Nothing else changed. sourceHash 3dfec685aa5c6a84 matches, status machine.

### Language fa (language-fa-4, round 1)

- None. Safety and ages: «برای کودک زیر ۲ سال، اصلاً زمانی برای صفحه‌نمایش برنامه‌ریزی نکنید: سازمان جهانی بهداشت (۲۰۱۹) در این سن زمان صفحه‌نمایش را توصیه نمی‌کند»; Australia (۲۰۱۹) as one country's figure, ۲ hours, schoolwork not counted; from ۵ no number of hours; the plate planner's «اگر کودک زیر ۳ سال دور و برتان است، اصلاً از سنجاق یا گیره استفاده نکنید»; the child never carries messages between two homes; ADHD/autism with the people who support the child. Facts: ten minutes, up to six people, four weeks, ۱۵ دقیقه and ۴ تا ۸ سال; two footnotes and four links unchanged. Every planner label matches messages/fa.json (toolFamilyScheduler): «شروع با یک الگو», «روزهای مدرسه», «بدون صفحه», «محدود», «صفحه آزاد», «همهٔ خانواده», «قانون‌های ما به زبان ساده», «چاپ». Glossary: «زمان تفریحی پای صفحه‌نمایش», «سازمان جهانی بهداشت». Frontmatter: sourceHash 3dfec685aa5c6a84 matches, status machine, title 54 characters, description 157.
- Optional: «تا هیچ‌کس روزی پنجاه بار سر _اینکه آیا_ بحث نکند» is stiff; write «تا هیچ‌کس روزی پنجاه بار سر _اینکه بشود یا نه_ بحث نکند». Heading «سه حرکت» → «سه قدم».

### Language fa (language-fa-4, round 2)

- None. Only «اینکه بشود یا نه» and the heading «سه قدم» changed; sourceHash 3dfec685aa5c6a84 unchanged.

### Language fr (language-fr-5, round 1)

Safety: complete. Under 2: "ne prévoyez aucun créneau d'écran : l'OMS (2019) ne recommande pas d'écran à cet âge"; Australia (2019) kept as "le chiffre d'un seul pays", 2 heures par jour, schoolwork not counted; "À partir de 5 ans, nous ne donnons pas de nombre d'heures"; two homes, "votre enfant ne sert jamais de messager"; TDAH/autism sentence; under 3, "n'utilisez aucune épingle ni attache". Facts: ten minutes, six people, four weeks, 15 minutes, 4 to 8 years, [^1] and [^2] in place, both links: all match. Tool labels checked against messages/fr.json (toolFamilyScheduler): tool title "Planning familial du temps d'écran", « Partir d'un modèle », **Jours d'école**, « Sans écran », « Limité », « Écrans permis », « Toute la famille », « Nos règles en mots »: all as the app shows them. sourceHash 3dfec685aa5c6a84 = source, status machine, title 57, description 153. U+00A0 before : ; ? and inside « »: none missing.

Problems: None blocking. Optional:

- "Pour le reste de vos règles à la maison, voyez [les règles d'écran en famille]": "voyez" is stiff. Write "consultez".
- For the advisor: the under-2 sentence cites WHO only, as the source does. The translation skill leads with the French commission in fr (no screens before 3); not added, which is right without a ruling. If wanted: "(avant 3 ans selon la commission d'experts sur l'exposition des jeunes aux écrans, 2024)" with its footnote.

### Language fr (language-fr-5, round 2)

Checked the diff (dcde641): "voyez" → "consultez", as suggested. Nothing else changed; sourceHash, status, title and U+00A0 typography checked again. None.

Editor fa, follow-ups (2026-12-12), editor-fa-B: footnote dates in Persian.

Language fa, follow-ups (2026-12-12), language-fa-fB: pass.

Editor ar, follow-ups (2026-12-12), editor-ar-B: footnote 2 date in Arabic.

Language ar, follow-ups (2026-12-12), language-ar-fB: pass

Editor es, follow-ups (2026-12-12), editor-es-B: link text "planificador familiar de pantallas" (tool title).

Language es, follow-ups (2026-12-12), language-es-fB: pass. Planner link text "planificador familiar de pantallas" matches the tool title; nothing else changed.

## Verdicts

| Check              | Verdict | Text             | By              | Date       |
| ------------------ | ------- | ---------------- | --------------- | ---------- |
| Writer             | written |                  | writer-3e       | 2026-12-11 |
| Sources            | pass    | 00ea594bf95e7faa | sources-ce      | 2026-12-11 |
| Quality and safety | pass    | 00ea594bf95e7faa | safety-ce       | 2026-12-11 |
| Translator ar      | written |                  | translator-ar-5 | 2026-12-11 |
| Language ar        | pass    | 89a250f1311f6519 | language-ar-fB  | 2026-12-12 |
| Translator es      | written |                  | translator-es-5 | 2026-12-11 |
| Language es        | pass    | 95fd9bb52a889ecd | language-es-fB  | 2026-12-12 |
| Translator fa      | written |                  | translator-fa-4 | 2026-12-11 |
| Language fa        | pass    | 32e8432f79134199 | language-fa-fB  | 2026-12-12 |
| Translator fr      | written |                  | translator-fr-5 | 2026-12-11 |
| Language fr        | pass    | ab38122d29d02324 | language-fr-5   | 2026-12-11 |
| Translator pt      | written |                  | Claude Sonnet 5.5 | 2026-12-15 |
| Language pt        | pass    | 0bc8e804358cb12e | Claude Opus 5.5   | 2026-12-15 |
| Advisor            | pass    | 00ea594bf95e7faa | advisor         | 2026-12-11 |
