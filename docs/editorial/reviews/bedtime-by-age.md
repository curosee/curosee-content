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

| Source | What was read | Supports |
| --- | --- | --- |
| [Paruthi et al. 2016, AASM](https://doi.org/10.5664/jcsm.5866) | full text (two pages), from the [University of Washington copy](https://depts.washington.edu/dbpeds/pediatricsleepdurationconsensus.pdf) | All hours in the chart: 1-2 years 11-14 and 3-5 years 10-13 (both "including naps"), 6-12 years 9-12, 13-18 years 8-10 |
| [WHO 2019](https://www.who.int/news/item/24-04-2019-to-grow-up-healthy-children-need-to-sit-less-and-play-more) | press release | WHO (2019) gives the same hours for ages 1 to 4 (1-2 years 11-14, 3-4 years 10-13) |
| [Réseau Morphée 2020](https://reseau-morphee.fr/wp-content/uploads/2021/01/Brochure-le-sommeil-de-lenfant-Reseau-Morphee-2020-12-18.pdf) | full brochure text (French, ages 3 to 10) | Stops at 11 hours for school-age children (it gives 9-11 for ages 6-13); look at how the child is by day; hold each fifteen-minute step four days (its "bedtime fading" method, p. 14); shifting the weekend wake-up by more than an hour is "comme changer de fuseau horaire" |
| [Mindell et al. 2010](https://doi.org/10.1016/j.sleep.2009.04.012) | abstract, read through the Europe PMC API (PMC and PubMed refused) | A survey of 29,287 children under three... clearly later... slept less in total. (The countries are Australia, Canada, New Zealand, UK and US against 12 Asian ones) |
| [AAP, HealthyChildren](https://www.healthychildren.org/English/healthy-living/sleep/Pages/healthy-sleep-habits-how-many-hours-does-your-child-need.aspx) | page | From puberty, the body clock can shift by up to two hours |
| [Royal Children's Hospital Melbourne](https://www.rch.org.au/kidsinfo/fact_sheets/childhood_obstructive_sleep_apnoea_osa/) | page | Loud snoring, pauses, gasping: see a doctor |

Writer's notes:

- **How to redo the chart.** Lights-out = wake-up time minus night sleep. Early end uses the most hours, late end the fewest, bold is halfway. Night sleep: 1-2 years = 11-14 minus an assumed two-hour nap = **9-12**; 3-5 years = **10-13** (no nap assumed); 6-12 = **9-12**; 13-18 = **8-10**. Columns 1-2 and 6-12 are identical for that reason. It is not a mistake.
- Example: up at 7.00, age 6-12: 7.00 minus 12 h = 7.00 pm; 7.00 minus 9 h = 10.00 pm; halfway 8.30 pm.
- The script: `for wake in (360,390,420,450): for lo,hi in ((9,12),(10,13),(9,12),(8,10)): early=(wake-hi*60)%1440; late=(wake-lo*60)%1440; mid=(early+late)//2` (minutes since midnight). Its output:

| Up at | 1-2 (9-12 h) | 3-5 (10-13 h) | 6-12 (9-12 h) | 13-18 (8-10 h) |
| --- | --- | --- | --- | --- |
| 6.00 | 6.00 to 9.00, middle 7.30 | 5.00 to 8.00, middle 6.30 | 6.00 to 9.00, middle 7.30 | 8.00 to 10.00, middle 9.00 |
| 6.30 | 6.30 to 9.30, middle 8.00 | 5.30 to 8.30, middle 7.00 | 6.30 to 9.30, middle 8.00 | 8.30 to 10.30, middle 9.30 |
| 7.00 | 7.00 to 10.00, middle 8.30 | 6.00 to 9.00, middle 7.30 | 7.00 to 10.00, middle 8.30 | 9.00 to 11.00, middle 10.00 |
| 7.30 | 7.30 to 10.30, middle 9.00 | 6.30 to 9.30, middle 8.00 | 7.30 to 10.30, middle 9.00 | 9.30 to 11.30, middle 10.30 |

- Our own view: starting in the middle, the two-hour nap, feeding the children first. No source for them.
- Under-1s are left out on purpose: a lights-out time makes no sense with several naps and night feeds.

## Problems

- Safety/quality, round 1: The chart: all 48 times recomputed from the hours in the record, all right. The nap rule (an hour's nap, an hour later) is right too. Nothing on this page is dangerous.
- Safety/quality, round 1: Quality, the biggest: where do I start? Three times the page says in the middle ("We'd start in the middle: 8.30", "where we'd begin", "start in the middle" in the description). Then "note when your child really falls asleep. Start there, even if it's 10.30". A parent who obeys the bold puts a 10.30 sleeper to bed at 8.30, for two hours of fighting. The bold is where you are going. Write "We'd aim for the middle" in all three, and end the first paragraph with tonight, since at 9.15 the 8.30 is gone: "Get there fifteen minutes at a time."
- Safety/quality, round 1: Quality: does the bold suit each age? In the middle of a group, yes. At its edges, no. Up at 7, the four-year-old (7.30) goes to bed an hour before the toddler (8.30): every parent of two will think it is a mistake. A fifth birthday to a sixth gains an hour; a twelve-year-old at 8.30 becomes 10.00 at thirteen. Put the assumption in the column heads, "1 to 2 years, with a 2-hour nap" and "3 to 5 years, no nap", and add under the table: "Just moved up a column? Look towards the earlier times. About to move on? The later ones." (our view; say so).
- Safety/quality, round 1: Quality, the late dinner: "let them come back to the table for the fruit". Dinner is at nine, the bold said 8.30: the child comes back when they should be asleep. And a family up at 9 in August finds no row. Write: "Up later than 7.30? Every half hour in the morning is half an hour at night." Fruit: "Feed the children at seven; the fruit at your table is tomorrow's breakfast" or cut. "you may not know a single child who is in bed at 7.30" speaks for three countries with a survey of none of them: "where dinner is at nine, 7.30 can sound like a joke".
- Safety/quality, round 1: SAFETY, small: "Dragged out of bed, or asleep in the car? Try fifteen minutes earlier." A child who stops breathing at night is dragged out of bed too, however early the lamp goes off. Add: "Plenty of hours and still exhausted? See When to get help." There, add the teenager, who is in the chart: "or if your teenager sleeps badly and has seemed low for weeks." Open.
- Safety/quality, round 1: Quality: babies. A parent of a ten-month-old searches "by age" too. One line under the hours: "Under one, there is no chart: naps and night feeds decide."
- Safety/quality, round 1: Quality, tics: the lightest of the four. "The chart says when. For what to do with the tablet, see" reads like a leaflet: "Still a tablet in the way? See ...". Title is 69 characters, but the search title does the work. The table is our one thing nobody else has: read down, it answers tonight. Check it at phone width, five columns is the limit.
- Safety/quality, round 1: Quality, keep: cartwheels at 9.15, the sharks, "still good company at four in the afternoon", and "The backwards evening", which teaches the same counting-back as the chart: the best offline step of the four. Nothing repeats `screen-time-before-bed`. The next writer: `bedtime-routine-chart` must not reuse it.

## Verdicts

| Check | Verdict | Text | By | Date |
| --- | --- | --- | --- | --- |
| Writer | written | | writer-3 | 2026-12-11 |
| Sources | pending | | | |
| Quality and safety | fail: not for danger; two different instructions on where to start, and the bold time misfits children at the edge of an age group | 00816a54079b93b1 | safety-6 | 2026-12-11 |
| Advisor | pending | | | |
