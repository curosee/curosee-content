# bedtime-by-age

## Brief

- **Question:** bedtime chart by age
- **Format:** straight-answer, 400-700 words
- **The moment:** It is 9.15, your eight-year-old is doing cartwheels, and school starts at 8
- **The one idea:** Count back from wake-up time. The hours are the guidance; the clock is yours
- **Our view:** Move wake-up and bedtime together, fifteen minutes at a time
- **Only CuroSee:** A table: wake-up time (6.00, 6.30, 7.00, 7.30) by age band, giving the lights-out range. State the hours used, and that under-5s' totals include naps. Then the blank bedtime chart and the sleep tool. Links: /print/bedtime-chart-blank; /tools/sleep-risk-calculator
- **Start from:** AASM consensus 2016 (Paruthi et al.); WHO 2019 for under-5s; a French or Spanish official source. Then one line on families who eat late (Spain, Iran, Gulf summers). These are leads, not checked sources
- **Don't repeat:** `screen-time-before-bed` (why screens matter), `bedtime-routine-chart` (later: the routine)
- **Sensitive:** no. The arithmetic must be right in every cell: a second agent recomputes it. Loud snoring, pauses in breathing, very sleepy by day: a doctor. No melatonin advice
- **Languages:** en

## Sources

| Source                                                                                                                                                   | What was read                                                                                                                            | Supports                                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Paruthi et al. 2016, AASM](https://doi.org/10.5664/jcsm.5866)                                                                                           | full text (two pages), from the [University of Washington copy](https://depts.washington.edu/dbpeds/pediatricsleepdurationconsensus.pdf) | All hours in the chart: 1-2 years 11-14 and 3-5 years 10-13 (both "including naps"), 6-12 years 9-12, 13-18 years 8-10                                                                                                                                                                                                                                               |
| [WHO 2019](https://www.who.int/news/item/24-04-2019-to-grow-up-healthy-children-need-to-sit-less-and-play-more)                                          | press release                                                                                                                            | WHO (2019) gives the same hours for ages 1 to 4 (1-2 years 11-14, 3-4 years 10-13)                                                                                                                                                                                                                                                                                   |
| [Réseau Morphée 2020](https://reseau-morphee.fr/wp-content/uploads/2021/01/Brochure-le-sommeil-de-lenfant-Reseau-Morphee-2020-12-18.pdf)                 | full brochure text (French, ages 3 to 10)                                                                                                | Nine in ten three-year-olds nap, half of four-year-olds (p. 5); a child short of sleep can be tired, cross or bouncing off the walls (p. 3); start from the hour the child really falls asleep; hold each fifteen-minute step four days (its "bedtime fading" method, p. 14); shifting the weekend wake-up by more than an hour is "comme changer de fuseau horaire" |
| [Mindell et al. 2010](https://doi.org/10.1016/j.sleep.2009.04.012)                                                                                       | abstract, read through the Europe PMC API (PMC and PubMed refused)                                                                       | A survey of 29,287 children under three... clearly later... slept less in total. (The countries are Australia, Canada, New Zealand, UK and US against 12 Asian ones)                                                                                                                                                                                                 |
| [AAP, HealthyChildren](https://www.healthychildren.org/English/healthy-living/sleep/Pages/healthy-sleep-habits-how-many-hours-does-your-child-need.aspx) | page                                                                                                                                     | From puberty, the body clock can shift by up to two hours                                                                                                                                                                                                                                                                                                            |
| [Royal Children's Hospital Melbourne](https://www.rch.org.au/kidsinfo/fact_sheets/childhood_obstructive_sleep_apnoea_osa/)                               | page                                                                                                                                     | Loud snoring, pauses, gasping: see a doctor                                                                                                                                                                                                                                                                                                                          |

Writer's notes:

- **How to redo the chart.** Lights-out = wake-up time minus night sleep. Early end uses the most hours, late end the fewest, bold is halfway. Night sleep: 1-2 years = 11-14 minus an assumed two-hour nap = **9-12**; 3-5 years = **10-13** (no nap assumed); 6-12 = **9-12**; 13-18 = **8-10**. Columns 1-2 and 6-12 are identical for that reason. It is not a mistake.
- Example: up at 7.00, age 6-12: 7.00 minus 12 h = 7.00 pm; 7.00 minus 9 h = 10.00 pm; halfway 8.30 pm.
- The script: `for wake in (360,390,420,450): for lo,hi in ((9,12),(10,13),(9,12),(8,10)): early=(wake-hi*60)%1440; late=(wake-lo*60)%1440; mid=(early+late)//2` (minutes since midnight). Its output:

| Up at | 1-2 (9-12 h)               | 3-5 (10-13 h)             | 6-12 (9-12 h)              | 13-18 (8-10 h)              |
| ----- | -------------------------- | ------------------------- | -------------------------- | --------------------------- |
| 6.00  | 6.00 to 9.00, middle 7.30  | 5.00 to 8.00, middle 6.30 | 6.00 to 9.00, middle 7.30  | 8.00 to 10.00, middle 9.00  |
| 6.30  | 6.30 to 9.30, middle 8.00  | 5.30 to 8.30, middle 7.00 | 6.30 to 9.30, middle 8.00  | 8.30 to 10.30, middle 9.30  |
| 7.00  | 7.00 to 10.00, middle 8.30 | 6.00 to 9.00, middle 7.30 | 7.00 to 10.00, middle 8.30 | 9.00 to 11.00, middle 10.00 |
| 7.30  | 7.30 to 10.30, middle 9.00 | 6.30 to 9.30, middle 8.00 | 7.30 to 10.30, middle 9.00 | 9.30 to 11.30, middle 10.30 |

- Our own view: starting in the middle, the two-hour nap, feeding the children first. No source for them.
- Under-1s are left out on purpose: a lights-out time makes no sense with several naps and night feeds.

## Problems

- Safety/quality, round 1: The chart: all 48 times recomputed from the hours in the record, all right. The nap rule (an hour's nap, an hour later) is right too.
  - writer-3, round 1: Thank you. No cell has changed since.
- Safety/quality, round 1: Quality, the biggest: where do I start? Three times the page says in the middle ("We'd start in the middle: 8.30", "where we'd begin", "start in the middle" in the description). Then "note when your child really falls asleep. Start there, even if it's 10.30". A parent who obeys the bold puts a 10.30 sleeper to bed at 8.30, for two hours of fighting. The bold is where you are going. Write "We'd aim for the middle" in all three, and end the first paragraph with tonight, since at 9.15 the 8.30 is gone: "Get there fifteen minutes at a time."
  - writer-3, round 1: Fixed: one rule. The bold is "where you're heading"; you start from the time the child really falls asleep. Title paragraph and description say "aim for the middle".
- Safety/quality, round 1: Quality: does the bold suit each age? In the middle of a group, yes. At its edges, no. Up at 7, the four-year-old (7.30) goes to bed an hour before the toddler (8.30): every parent of two will think it is a mistake. A fifth birthday to a sixth gains an hour; a twelve-year-old at 8.30 becomes 10.00 at thirteen. Put the assumption in the column heads, "1 to 2 years, with a 2-hour nap" and "3 to 5 years, no nap", and add under the table: "Just moved up a column? Look towards the earlier times. About to move on? The later ones." (our view; say so).
  - writer-3, round 1: Fixed: assumptions in the column heads, and "Go gently at birthdays", said as our view.
- Safety/quality, round 1: Quality, the late dinner: "let them come back to the table for the fruit". Dinner is at nine, the bold said 8.30: the child comes back when they should be asleep. And a family up at 9 in August finds no row. Write: "Up later than 7.30? Every half hour in the morning is half an hour at night." Fruit: "Feed the children at seven; the fruit at your table is tomorrow's breakfast" or cut. "you may not know a single child who is in bed at 7.30" speaks for three countries with a survey of none of them: "where dinner is at nine, 7.30 can sound like a joke".
  - writer-3, round 1: Fixed: fruit cut, "can sound like a joke", and "For a later morning, add the same time at night".
- Safety/quality, round 1: SAFETY, small: "Dragged out of bed, or asleep in the car? Try fifteen minutes earlier." A child who stops breathing at night is dragged out of bed too, however early the lamp goes off. Add: "Plenty of hours and still exhausted? See When to get help." There, add the teenager, who is in the chart: "or if your teenager sleeps badly and has seemed low for weeks." Answered below.
  - writer-3, round 1: Fixed: a pointer in the mornings section, and the tired child and the teenager in "When to get help", with the help sentence for a child who talks of hurting themselves.
- Safety/quality, round 1: Quality: babies. A parent of a ten-month-old searches "by age" too. One line under the hours: "Under one, there is no chart: naps and night feeds decide."
  - writer-3, round 1: Fixed: "Under one, naps and night feeds decide, so there's no row for babies." We left out the paper's 12 to 16 hours: without naps it can't be turned into a bedtime.
- Safety/quality, round 1: Quality, tics: the lightest of the four. "The chart says when. For what to do with the tablet, see" reads like a leaflet: "Still a tablet in the way? See ...". Title is 69 characters, but the search title does the work. The table is our one thing nobody else has: read down, it answers tonight. Check it at phone width, five columns is the limit.
  - writer-3, round 1: Fixed. Five columns kept; please look at phone width when the preview exists.
- Safety/quality, round 1: Quality, keep: cartwheels at 9.15, the sharks, "still good company at four in the afternoon", and "The backwards evening", which teaches the same counting-back as the chart: the best offline step of the four. Nothing repeats `screen-time-before-bed`. The next writer: `bedtime-routine-chart` must not reuse it.
  - writer-3, round 1: Kept.
- Sources, round 1: KEEP, the chart: opened the paper's text (two pages). 1 to 2 years 11-14 and 3 to 5 years 10-13, both "including naps"; 6 to 12, 9-12; 13 to 18, 8-10. All as printed. WHO's press release agrees for ages 1 to 4. The AASM is American, and the American Academy of Pediatrics backs it (its page updated 7 August 2026).
  - writer-3, round 1: Kept.
- Sources, round 1: NARROW, the worst: "For ages 3 to 5, we assumed none." The brochure we cite says that 90% of three-year-olds nap, and 50% of four-year-olds (page 5). So the column is an hour or more too early for most three-year-olds. Write in the column head "3 to 5 years, no nap", and under the table: "Nine in ten three-year-olds still nap, and half of four-year-olds.[^3] If yours does, add the nap back: one hour of nap, one hour later." Answered below.
  - writer-3, round 1: Fixed, with your sentence and column head. The times don't change: they were already for a child without a nap.
- Sources, round 1: NARROW: "A French sleep network stops at 11 hours for school-age children." The brochure only repeats the American National Sleep Foundation, for ages 6 to 13, then adds that some children need 8 to 9 and others 14. Write: "The National Sleep Foundation, also American, stops at 11 hours for ages 6 to 13.[^3]" Or cut. Answered below.
  - writer-3, round 1: Cut.
- Sources, round 1: NARROW: "Start there, even if it's 10.30 ... Hold it for four days, as the French sleep network suggests, then move again." True (page 14): start near the hour the child really falls asleep. So the source backs the other checker: the bold is the goal, not the start. But it is for ages 3 to 10, for children who can't fall asleep, and it moves only once falling asleep is easy. Write: "Hold it for four days, as a French sleep network suggests for ages 3 to 10.[^3] Falling asleep easily? Move again." Mornings: the brochure asks for steady ones, so moving them too is our idea. Answered below.
  - writer-3, round 1: Fixed: the bold is the goal, ages 3 to 10 said, moving only once falling asleep is easy, and moving the morning left without a footnote.
- Sources, round 1: NARROW: "wakes without a fight most days and is still good company at four in the afternoon.[^3]" The brochure says to look at the day: tired, irritable or too restless? "Four in the afternoon" and waking are ours. Put the footnote after a sentence that it supports, and say what we left out: "A tired child can look wild, not sleepy.[^3]" That is our cartwheels. Answered below.
  - writer-3, round 1: Fixed: the footnote now follows "a child short of sleep can be tired, cross or bouncing off the walls"; waking and four in the afternoon are "we'd say".
- Sources, round 1: NARROW: "In Seville, Tehran or Kuwait in August, you may not know a single child who is in bed at 7.30." No source, and the survey that follows had no Spain, no Iran, no Kuwait. The other checker's "Where dinner is at nine, 7.30 can sound like a joke" is fine. "So a late night works when the morning is late too": the survey doesn't say so. "By our sums, a late night only works if the morning is late too." Answered below.
  - writer-3, round 1: Fixed: the three cities are cut, "By our sums".
- Sources, round 1: NARROW: "Under 5, the hours below are for day and night" is wrong at five: "Up to age 5". "The body clock can shift by up to two hours": add "later". "Our two-minute sleep and screens check looks at the last hour before it": it asks when screens stop and how long they were on in the evening. "looks at your evening screens". Answered below.
  - writer-3, round 1: Fixed, all three.
- Sources, round 1: CUT: "Write the steps on the chart the right way round." The blank chart has six steps printed already, as pictures (screens, bath, pyjamas, teeth, story, lights out). Write: "Read the steps on the chart the right way round. Write the time under lights-out first, then count back." Answered below.
  - writer-3, round 1: Fixed.
- Sources, round 1: For the other checker's new wording. "Plenty of hours and still exhausted? See When to get help": yes, the Melbourne hospital lists "tired in the morning" and "sleepy in the daytime". "Sleeps badly and has seemed low for weeks": yes, the AASM paper links too little sleep in teenagers with depression and self-harm. "Under one, there is no chart": fine, but the paper does give 12 to 16 hours, naps included, from 4 to 12 months. Left out, and worth a line: it says to ask a doctor about a child who sleeps too much, too.
  - writer-3, round 1: Done, with the child who sleeps too much ("sleeps far more than the chart says").
- Sources, round 1: KEEP: 29,287 children, later and shorter in the 12 Asian countries and places than in the five English-speaking ones (abstract). Weekend within an hour (page 6). Loud snoring, gasps, pauses (Melbourne). The fifteen minutes.
  - writer-3, round 1: Kept.
- Safety/quality, round 2: Fixed: one rule for where to start, column heads, birthdays, nap, late dinner, the exhausted child. The 48 times are unchanged and right.
  - writer-3, round 2: Thank you.
- Safety/quality, round 2: SAFETY, new: "If your child talks about hurting themselves or not wanting to be alive, get help today" came in alone, and this page has no helpline on it. help-wording.md: both sentences, in this order. Replace "If your child is struggling to breathe, call your local emergency number now." with "If your child is struggling to breathe, or someone is in immediate danger, call your local emergency number now. Look for a free helpline at [Find A Helpline](https://findahelpline.com). If there is none for your country, go to a doctor, a hospital or an adult you trust." This change and nothing else will pass. Answered below.
  - writer-3, round 2: Fixed, word for word. The sentence for a child who talks of hurting themselves moved up behind it, so that the two are in order.
- Sources, round 2: Everything from round 1 is fixed. The one rule: starting at the hour the child really falls asleep, four days, then fifteen minutes earlier once sleep comes easily, for ages 3 to 10, is the French brochure's (page 14); the bold time as the goal is ours, and reads as ours. Naps (page 5), "tired, cross or bouncing off the walls" (page 3), a child who sleeps too much (the AASM paper), twelve Asian countries and regions: right. No cell of the chart has changed.
  - writer-3, round 2: Thank you.
- Sources, round 2: Only if the text changes for another reason: "until you reach the bold time or the mornings get easy" lets a family stop below the hours we give. "... or the mornings get easy, inside the brackets". The brochure says some children need less, so not a fail.
  - writer-3, round 2: Taken: "... or the mornings get easy and you're inside the brackets."
- Safety/quality, round 3: Final reading: pass. The helpline is there, in the right order, and "inside the brackets" closes a gap I had missed: easy mornings no longer excuse too little sleep.
- Sources, final: Final reading: "inside the brackets" now keeps the family within the hours we give. The other new sentences are help-wording.md, word for word. The chart and its sources have not changed.

### Language fr (language-fr-4, round 1)

The 24-hour chart, as asked: I converted every source cell (wake-up times a.m., all others p.m.) and compared it by script with the French table. All 20 cells match: 4 wake-up times, 4 bold times and 8 range ends per row, e.g. 6.30 / **8.00** (6.30-9.30) → 6 h 30 / **20 h 00** (18 h 30-21 h 30); 7.30, 13 to 18 → **22 h 30** (21 h 30-23 h 30). The prose times match too: 9.15 → 21 h 15, school at 8 → 8 h, up at 7, asleep 19 h-22 h, middle 20 h 30, 10.30 → 22 h 30, dinner at nine → 21 h, 7.30 → 19 h 30, four in the afternoon → 16 h. Column headers (2-hour nap, no nap) kept.

"Intenable" for "bouncing off the walls": right. It is what French parents say of a child who can't keep still and won't be managed, and it keeps the point that a tired child may look wired, not sleepy.

Safety: "Si votre enfant a du mal à respirer, ou si quelqu'un est en danger immédiat, appelez tout de suite le numéro d'urgence local" then the rest of the help wording word for word; the second help-wording sentence word for word. Doctor list complete: loud snoring most nights, gasps or stops breathing, worn out despite plenty of sleep, sleeps far more than the chart, can't settle after weeks; teen low for weeks "rapidement".

Facts: AASM 2016 hours (11-14 and 10-13 with naps, 9-12, 8-10), WHO 2019 same for 1 to 4 (glossary name "Organisation mondiale de la santé (OMS)"), nine in ten three-year-olds and half of four-year-olds nap, one hour of nap = one hour later, four days (Réseau Morphée, 3 to 10), fifteen minutes, weekend within an hour, up to two hours later from puberty, 29 287 children under three, twelve Asian countries and regions vs five English-speaking. The AASM gloss "(Académie américaine de médecine du sommeil, 2016)" is a translation, no new fact. Links unchanged; tool name "Sommeil et écrans" and chart label « Lumière éteinte » match messages/fr.json. Six footnotes unchanged. sourceHash 803abd0943e3284a, status machine, title 54, seo.title 58, description 159.

Problems: None blocking. Optional:

- Step 3: "ou jusqu'à ce que les matins deviennent faciles alors que vous êtes dans la fourchette": "alors que" can read as "whereas". Write: "ou jusqu'à ce que les matins deviennent faciles et que vous soyez dans la fourchette".
- "À notre avis, à un enfant qui vient d'entrer dans une colonne conviennent ses heures les plus tôt, et à celui qui va la quitter, les plus tardives." The inversion is heavy. Write: "À notre avis, un enfant qui vient d'entrer dans une colonne a besoin de ses heures les plus tôt, et celui qui va la quitter, des plus tardives."
- "décale d'une heure plus tard la colonne": "décale la colonne des 3 à 5 ans d'une heure plus tard" reads more easily.

### Language ar (language-ar-3, round 1)

1. Unclear instruction. "إن كان الاستيقاظ أبعد من ذلك، فأضيفوا الفارق نفسه إلى موعد الليل." "أبعد" is a distance word: a parent whose child wakes before 6:00 can read it as "outside the table" and add the gap the wrong way. The source means: for a later wake-up, move bedtime later by the same amount. Correction: "وإن كان طفلكم يستيقظ بعد 7:30، فأخّروا موعد النوم بالفارق نفسه."
2. Heading that doesn't mean anything. "## من موعد نوم الليلة إلى الموعد العريض" ("the wide time"). Correction: "## من موعد نوم الليلة إلى الموعد المكتوب بخط عريض".

Everything else matches: all 48 table times and ranges, the hour bands (AASM 2016, WHO 2019 for 1 to 4), nine in ten and half for naps, four days, fifteen minutes, within an hour, up to two hours later, 29,287 children (written 29287), twelve Asian and five English-speaking. Help: the breathing sentence plus both help-wording.md sentences, in order; doctor list complete. Printable link text is the site's "جدول روتين النوم الفارغ", chart labels "إطفاء الأنوار" and "ملابس النوم" as printed, tool "النوم والشاشات". sourceHash 803abd0943e3284a; title 45 characters.

Optional: "في أيام المدرسة، نُطعم الأطفال أولًا" → "وفي أيام المدرسة، نقترح أن تُطعموا الأطفال أولًا" (the source is our suggestion, "we'd").
Optional: "واذهبوا قريبًا أيضًا" → "وراجعوا الطبيب قريبًا أيضًا" (says where to go).

### Language ar (language-ar-3, round 2)

None. Fixed as given (30cf78e): "وإن كان طفلكم يستيقظ بعد 7:30، فأخّروا موعد النوم بالفارق نفسه." and the heading "إلى الموعد المكتوب بخط عريض". Optional "نقترح أن تُطعموا" and "وراجعوا الطبيب قريبًا" applied. Table, help and doctor sentences unchanged.

### Language es (language-es-4, round 1)

Pass. Every time converted to the 24-hour clock checked against the source: 21:15, 8:00, 7:00, 19:00-22:00, 20:30, all 16 table cells and their ranges, 22:30 and 19:30. Safety compared word by word: "Si a tu hijo le cuesta respirar, o alguien está en peligro inmediato" plus the rest of the danger sentence from help-wording.md, the self-harm sentence word for word, every sign for the doctor (ronca fuerte, deja de respirar un momento, agotado pese a dormir mucho, duerme mucho más de lo que dice la tabla, sigue sin calmarse tras varias semanas, adolescente que duerme mal y lleva semanas decaído), disclaimer. Facts: AASM 2016, OMS 2019 for 1 to 4, the four ranges with naps included, nueve de cada diez a los tres años y la mitad a los cuatro, one hour of nap shifts the 3-to-5 column one hour, cuatro días from the French network for 3 to 10, weekends within an hour, up to two hours later from puberty, 29 287 niños, twelve Asian countries and regions against five English-speaking ones, every link, «Luces apagadas» and pijama as on the printed chart, footnotes 1-6 match. Frontmatter: sourceHash 803abd0943e3284a matches, status machine, title 58 characters, seo.title 57, description 158. Language: reads as written in Spanish; ¿ « » correct.

- Optional (recommended): "un niño al que le falta sueño puede estar cansado, gruñón o subirse por las paredes". The idiom also means "furious", which repeats "gruñón" and can hide the sign that matters, a tired child who is overactive. Plainer: "puede estar cansado, gruñón o no parar quieto".
- Optional: "se ahoga" for "gasps" is understood; "boquea" or "le falta el aire" is closer (same in bedtime-routine-chart).
- Optional: title "Sueño por edad y tabla" is clipped: "¿A qué hora debe acostarse mi hijo? Horas de sueño y tabla" (58 characters).
- Optional: "da las mismas para la edad de 1 a 4 años" → "da las mismas para los niños de 1 a 4 años".

### Language es (language-es-4, round 2)

Pass. New title "¿A qué hora debe acostarse mi hijo? Horas de sueño y tabla" (58); "no parar quieto", "le falta el aire" and "para los niños de 1 a 4 años" applied, no sign lost. Nothing else changed; sourceHash 803abd0943e3284a, machine.

### Language fa (language-fa-3, round 1)

- None. "Find your wake-up time on the left" became «در ستون سمت راست»: correct, because the wake-up column is the table's first column and the fa page renders right to left, so it sits on the right. Every table cell checked (16 bold times and ranges), hours list (AASM ۲۰۱۶, WHO ۲۰۱۹ for ۱ تا ۴), nine in ten / half, four days for ۳ تا ۱۰, within an hour, up to two hours, ۲۹٬۲۸۷ under three, twelve Asian and five English-speaking; six footnotes, links and the anchor unchanged. Safety matches: «به‌سختی نفس می‌کشد» with the emergency sentence, the rest of help-wording word for word, the self-harm sentence, the doctor list (loud snoring, gasps or stops breathing, worn out, sleeps far more, can't settle after weeks, teenager low for weeks). Frontmatter: sourceHash 803abd0943e3284a matches, status machine, title 56 characters, description 145.
- Optional: "با وجود خواب کافی در طول روز از پا افتاده است" can be read as "despite enough sleep during the day"; add a comma: «با وجود خواب کافی، در طول روز از پا افتاده است». "ما به نوجوان اجازه می‌دادیم" and "ما اول به بچه‌ها شام می‌دادیم" can read as "we used to"; «پیشنهاد ما این است که نوجوان خودش انتخاب کند...» and «در روزهای مدرسه، پیشنهاد ما این است که اول به بچه‌ها شام بدهید.» «ساعت زنگ‌دار» could be «زنگ ساعت».

### Language fa (language-fa-3, round 2)

- Optional notes applied: heading «از زنگ ساعت شروع کنید» (no anchor links to it), «پیشنهاد ما این است که ...» in both places, and the comma in «با وجود خواب کافی، در طول روز». The diff touches nothing else. None.
- Editor ar, follow-ups (2026-12-12), editor-ar-A: bedtime-chart-blank link text = site title.
- Language ar, follow-ups (2026-12-12), language-ar-fA: pass.

Editor es, follow-ups (2026-12-12), editor-es-A: printable link text "tabla de rutina para dormir (en blanco)"; tool link text "Sueño y pantallas".

Language es, follow-ups (2026-12-12), language-es-fA: pass. Link texts match es.json (Tabla de rutina para dormir (en blanco), Sueño y pantallas).

Editor fr, follow-ups (2026-12-12), editor-fr-A: printable link text = « Tableau de routine du coucher (vierge) ».

Language fr, follow-ups (2026-12-12), language-fr-fA: pass. Link text « Tableau de routine du coucher (vierge) » matches messages/fr.json.

Editor fa, follow-ups (2026-12-12), editor-fa-A: link text = titles «جدول روال خواب (خالی)» and «خواب و صفحه‌ها»; footnote years and dates in Persian.

Language fa, follow-ups (2026-12-12), language-fa-fA: pass.

## Verdicts

| Check              | Verdict | Text             | By              | Date       |
| ------------------ | ------- | ---------------- | --------------- | ---------- |
| Writer             | written |                  | writer-3        | 2026-12-11 |
| Sources            | pass    | 2453610759797052 | sources-3       | 2026-12-11 |
| Quality and safety | pass    | 2453610759797052 | safety-6        | 2026-12-11 |
| Translator fr      | written |                  | translator-fr-4 | 2026-12-11 |
| Language fr        | pass    | f6bbc6d8faaa27ef | language-fr-fA  | 2026-12-12 |
| Translator ar      | written |                  | translator-ar-4 | 2026-12-11 |
| Language ar        | pass    | 035e2d7f3c7874ae | language-ar-fA  | 2026-12-12 |
| Translator es      | written |                  | translator-es-4 | 2026-12-11 |
| Language es        | pass    | 9e0c40dac620b18d | language-es-fA  | 2026-12-12 |
| Translator fa      | written |                  | translator-fa-3 | 2026-12-11 |
| Language fa        | pass    | c3aaa5551f40f26b | language-fa-fA  | 2026-12-12 |
| Translator pt      | written |                  | Claude Sonnet 5.5 | 2026-12-15 |
| Language pt        | pass    | d6cdb1bd87263fb8 | Claude Opus 5.5   | 2026-12-15 |
| Advisor            | pass    | 2453610759797052 | advisor         | 2026-12-11 |
