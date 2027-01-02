# Classroom kit standard

The rules for writing and checking a classroom kit for pupils aged 6 to 12. The file format is in
[format.md](format.md); `content:check` enforces what a script can see. Everything else on this page is checked by
people or agents in the steps below. Working checklist: `.claude/skills/classroom-authoring/SKILL.md`.

The rules come from the teachers report and its research notes in the app repository
(`docs/review/2026-12-teachers/report.md` §4, §5, §8, §9 and `research/pedagogy-primary-lessons.md` §7 and §12). The
studies named below are the ones those notes cite; their links are under [Sources](#sources).

## What a kit promises

Awareness, one skill and one change the child chooses. **Never fewer hours.** Lessons alone hardly change screen time
(39 studies pooled: an effect of −0.10; a five-country trial with 3,147 pupils found no change). What works is a goal
the child chooses, a simple tracker and feedback, with the family doing a task together.

## Always

| #   | Rule                                                                                                       | Why, in a few words                                                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1   | One big idea and one skill per session                                                                     | More topics per session lower the effect; more sessions raise it (Jeong 2012)                                           |
| 2   | A goal the child chooses, a tracker and a moment of feedback                                               | The cluster that works: effect 0.145 with it, 0.001 without (Jones 2021)                                                |
| 3   | The order "notice, try, choose, share" across sessions                                                     | The order of the trials that worked (Robinson 1999)                                                                     |
| 4   | A thinking task after every story, picture or fact                                                         | A media lesson with no task raised aggression in grades 4 and 5 (Byrne 2009)                                            |
| 5   | Something the child can do alone today next to every risk                                                  | Fear helps only when the person can act, and least for habits (Peters 2013)                                             |
| 6   | Choices and reasons, not "you must"                                                                        | Choice-giving wording improved learning at 11 to 12 (Vansteenkiste 2005)                                                |
| 7   | Offline alternatives named and tried in class                                                              | In every programme that worked (Salmon 2005)                                                                            |
| 8   | A family sheet that is an activity the child leads                                                         | Child and parent together about double the effect (Jones 2021); a task gets done, a leaflet does not (Van Voorhis 2011) |
| 9   | A two-minute movement break (`move: true`)                                                                 | On-task behaviour improves, effect 0.60 (Watson 2017)                                                                   |
| 10  | A safeguarding box and an anonymous class measure on every teacher sheet                                   | Lessons on online life prompt disclosures; self-reported hours are not valid evidence (DfE 2023, Lubans 2011)           |
| 11  | A lesson that sends children to look far away or outdoors says aloud, in full: "We never look at the sun." | "Daylight helps my eyes" said alone could send a child to look at the sun (record: my-eyes-and-outdoors)                |

## Never

| #   | Rule                                                                                 | Why, in a few words                                                                                                     |
| --- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| 1   | Fear, shock images or worst-case stories                                             | Scare programmes increased the behaviour they target (Petrosino 2013)                                                   |
| 2   | Asking a pupil to say their screen hours, devices or family rules in front of others | Home completion is uneven and depends on adults; saying it aloud exposes the child (Robinson 1999)                      |
| 3   | Ranking pupils or classes, or showing individual scores                              | Use one class total fed by anonymous tokens (Turner 2024, by analogy)                                                   |
| 4   | Prizes for screen-free days                                                          | Rewards lower children's own motivation, d = −0.40 (Deci 1999)                                                          |
| 5   | Making the child responsible for the family's habits                                 | It "may create anxiety, family division and expect too much of children" (Burrows 2017)                                 |
| 6   | Counting a device a child needs to communicate, learn, see or hear as "screen time"  | Say so in `watchFor` when it matters (Communication Matters 2026)                                                       |
| 7   | Showing harmful content to make a point, or ending on bare facts                     | Facts alone left some children more vulnerable (Nathanson 2004)                                                         |
| 8   | Relying on a leaflet to reach parents                                                | Newsletters alone failed (Vik 2015, Hingle 2010)                                                                        |
| 9   | Promising a child secrecy, or questioning them, after they disclose something        | Listen, note their words, pass it on the same day (Éduscol)                                                             |
| 10  | Claiming that a session reduces screen time or prevents harm                         | The evidence shows small, uncertain effects (Lai 2025)                                                                  |
| 11  | A timer, a shout or a sudden noise as a signal                                       | A timer turns a signal into an amount of time (record: hard-to-stop); a shout or a sudden noise frightens some children |

## Claims

A sentence about health in pupil, poster or family text must be a claim from `content/guidelines/classroom.yml`.

- A figure reaches a child or a family **only through a claim id**: a `fact` block, `poster.claim`, `family.claim`,
  `show[].claim`, or a step's `read`. The template prints the claim's `statement` word for word. `content:check` refuses
  a number followed by an hour or minute word anywhere else in that text, in all five languages.
- **A teacher never retypes a claim's figure in `do`.** When the teacher reads a fact aloud, the claim goes in the
  step's `read` (at most two) and the sheet prints its statement. `do` says what to do with it ("Read the fact aloud.
  Ask why the body needs sleep."). The statements in `read` do not count in the 330 words.
- Every claim a kit uses is in its `claims` list; the kit page shows them with their sources.
- `verdict: careful` means the wording is the only safe one ("one to two hours outdoors" is attributed to its source,
  screens and mood are a small link that runs both ways). Do not paraphrase it.
- The claims editor opens every source again before listing it, and writes `opened` and `read` (`full` or `abstract`).
  A fact whose source could not be opened is not printed.
- Teacher text may explain a claim in more words; the source checker reads it against the claim's sources.
- **Name a study as the claim's `teacherNote` names it.** The technique group of the 204-study review is the "Goals,
  Feedback and Planning" group in English and « objectifs, retour et planification » in French, in every field. Another
  name reads as another finding (record: parents-meeting).
- **A `why` paragraph keeps the scope of its source:** which children, which country, which activity ("a trial in
  Guangzhou, China, added a 40-minute outdoor class each school day"). Without it, one study reads as true of every
  class, and one country's school rule as a fact in another (record: my-eyes-and-outdoors).
- Not on the list, so never printed: any daily hour limit for ages 6 to 12; dopamine "detox"; screens cause ADHD or
  autism; "digital dementia"; blue-light glasses; 20-20-20 as proven; a single figure for under-13 social media use; a
  "first smartphone" age.

## No hour limit of our own

No daily limit for ages 6 to 12 is given by WHO, by the 2026 US paediatric policy or by any French official text. The French 2024 commission refuses one: "tout seuil serait nécessairement arbitraire". So a kit sets
no limit, suggests none and asks no child to count hours. There is no single legal age for social media either: write
"check the rule where you live".

**Kits never ask for hours.** No prompt, option list, return slip or question to the class asks for hours, a clock
time ("Combien d'heures dors-tu ?", "What time do you go to bed?") or how much time a child spends on screens or
asleep ("How much screen time do you have?"). `content:check` refuses these questions in child and family text and in
the teacher's `ask` lines, in the five languages. A question about time in a game ("How long can you stand like a
tree?") is fine.

**What the teacher says about hours.** When a lesson touches hours, the spoken line says three things: at home, each
family decides; in class, no hours are counted; a device someone needs for talking, hearing, seeing, learning or health
is never counted as a screen. "Pas d'heures à compter" said alone could go home as "no limit" (record: my-day). A poster
line about needed devices keeps the wide wording, "a device someone needs stays with them", never a list of devices: a
list leaves children out and lets classmates police it (record: our-rules).

## Words to avoid

The list per language is `avoid` in `classroom.yml`; `content:check` refuses those words in pupil, poster, tracker,
board and family text. An entry matches the whole word and its regular forms, whatever the case and accents ("accro"
refuses "accros", not "accrocher"); an entry that ends in `*` also refuses every longer word it starts (`addict*`
refuses "addiction"). Write a stem with `*` only when every word it starts is one to avoid. Details:
[format.md](format.md#how-avoid-entries-match).

- **French:** the programmes never use "addiction", "détox" or "dépendance" for primary pupils, so the class material
  does not either. Use the programme's own words: "usage responsable du numérique", "usage raisonné", "règles d'hygiène
  de vie", "droit à la déconnexion", "attention". This is also why the class challenge is not called "détox" or
  "10 jours sans écrans".
- **Every language:** the glossary's `avoid` (`content/guidelines/glossary.yml`): no "addiction" outside a quoted
  source, no "zombie", no "digital heroin", no label for a child or a parent. These are fear framing or wrong clinical
  terms.
- Teacher text may name a word to explain why the class does not use it.

## Text that children read

**Ages 6 to 8 (level a).** The teacher reads everything aloud. A story or a character carries the idea. Pupils draw,
circle, sort pictures, act. At most 70 words on the sheet, pictures first, one task at a time. Say "this helps / this
does not help", with the reason. A first-grade reader manages about 30 to 60 words a minute (US norms, in English).

**Ages 9 to 12 (level b).** Short texts, at most 200 words on the sheet. Pupils can keep a private log, set one goal,
compare options and argue. Offer choices and ask for their reasons; avoid orders.

**Both.** Speak to the child ("tu", "you"). Plain, concrete words, short sentences. One idea per block. Black and white,
large type and wide spacing are the template's job: do not ask for colour or for a special font. A `board` line is
read by the pupils: the same rules apply to it. No invisible characters (zero-width spaces, soft hyphens): they hide a
word from the checks, and `content:check` refuses them.

**A goal has an object.** A child's goal, and every question about it, says what to try every time: "try my trick",
"did I try my trick?", never a bare "try". A bare "try" is heard as "try harder" (record: my-attention).

**A fair rule** is defined by what it does: it applies to everyone, it says why, and it protects. Never by who decided
it: "decided together" let a child take home a verdict of "unfair" on the family's rules (record: our-rules).

**Ages and class names.** In French teacher text, write the ages first and add the class names in brackets where they
help: "6 à 8 ans (CP-CE1)". Pupil, poster and family text uses neither ages nor class names. Outside the teacher text,
class names appear only in each country's programme lines.

**Classes of several levels.** `teacher.levels` says how to run both sheets in one room, for example who works alone
while the teacher reads aloud to the younger pupils.

**No fill-in-the-gap.** The 2026 French back-to-school circular says "Les « textes à trous » sont à proscrire". Pupil
sheets ask for full sentences or drawings: a `write` block gives full lines under a prompt. `content:check` refuses
`___` and dotted gaps.

**Family sheet.** One message, one thing to do together that the child leads, at about the reading level of a 10 to
12 year old. The optional return slip never asks for hours, devices or rules.

## Privacy

No pupil names, no class lists, no screen hours written or typed anywhere. The tracker is one class total, fed by
anonymous tokens or slips. A track block is the child's own boxes; nobody collects them.

**The anonymous count.** The teacher hands every pupil a token without being asked, and every pupil makes the same
gesture: a hand through the hole of an opaque box, the token dropped into a cup glued inside it or beside the cup. The
token is soft (a pompom) so that nobody hears where it falls; the teacher counts the cup. There is no number to reach,
and a token beside the cup is never a failure. The materials line and the steps use one word for the token. A token a
pupil must ask for becomes a show of hands, and one that clicks into a pot gives a child away (records: class-challenge,
our-rules).

After each count the teacher writes the total and empties the box, so that one day's tokens are not counted again the
next day and the totals do not only rise. A pupil who arrives after the count drops no token that day, and nothing is
said: a lone late token, or a box opened again for one token, would show what that pupil did. A class total is never
compared with another class. The kit that counts over many days says all three; in a five-day session they are part of
how the count is run (record: class-challenge).

**A question that could make a child give a private reason** (why they did not, what happens at home) is never
required; the class can always leave a sentence out, without blame. A required answer makes a private reason public
(record: our-rules).

## Help lines and the safeguarding box

- **No help-line or emergency number** in a kit or in `classroom.yml`. Numbers change and differ by country; they live in
  `content/guidelines/crisis-resources.yml` only. `content:check` refuses phone-like digit runs, any number from that
  file and any number after a call word ("appelez le", "call"). In text children or families read there is no
  exception: "119 études" is refused there too, so write the figure another way or leave it to the teacher text.
- **The safeguarding box** is `safeguarding.<locale>` in `classroom.yml`, printed on every teacher sheet. It names the
  school's own procedure and the designated person, says to listen and note the child's words, not to question the
  child and not to promise secrecy. It holds no phone number. One text per language; a person checks it for each
  country before it is relied on.
- `watchFor` says what to do when a pupil discloses something: listen, then the school's procedure.
- **A very young child who is often alone, or who looks after younger children,** goes to the safeguarding box in
  `watchFor`, in every language. "Thank them, no comment" is for what families choose, not for that. Three English
  checks found this case left as a planning fact (records: class-challenge, hard-to-stop, my-day).

## Programme lines

- Quote the programme's own wording in `programme.text`, with the class and subject in `place` and the address of the
  page you read it on in `url`.
- Say the kit **supports** or **builds** a programme line, never that it is "aligned with" one.
- Name only standards that the research notes mark as opened, quoted or not. A kit that counts no time carries no line
  about time spent online: such a line presents the kit as limiting time online (records: hard-to-stop, my-day).
- Class names (CP, CM2, grade 4) appear in each country's programme lines and, in brackets after the ages, in French
  teacher text (see [Ages and class names](#text-that-children-read)). Elsewhere, write ages.
- Do not print wording you could not open.

## Status

- `status: pilot` is public. Every sheet prints "trial version" and the kit page asks for feedback. It is the status of
  every kit until volunteer teachers have used it and their feedback has been applied through the steps below.
- `status: published` only then. It is still checked like any other change.
- `draft: true` in the French file hides the kit in every language; in another file it hides only that language.
  Nothing else hides it.
- **Only a person sets `reviewed`** on a translation, with `reviewedBy`. Agents set `machine`. Persian and Arabic kits
  stay `machine` until a fluent person compares them.
- Nothing says that a teacher, a person or a lawyer reviewed a kit unless one did and agrees to be named.

## How a kit is made

Roles are separate agents; nobody checks their own work. Writers and checkers run on Opus, fixed checks on Haiku, and
the language checker runs on a different model from the translator.

| Step | Who                                               | Output                                                                                                                            |
| ---- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Claims editor                                     | `classroom.yml`: each claim with its sources opened again, child wording in French and English                                    |
| 2    | Writer, per kit, in French                        | The kit file, from this standard, the claims list and the research notes                                                          |
| 3    | The script                                        | `npm run content:check`: schema, limits, words, claims                                                                            |
| 4    | Source checker, safety checker, classroom checker | A verdict each. The classroom checker reads as a CP and a CM2 teacher: can I run this tomorrow with 22 pupils, paper and a board? |
| 5    | Writer                                            | Fixes. A changed sentence goes back to the checkers                                                                               |
| 6    | Print check                                       | Every sheet rendered; one page each; read as a picture                                                                            |
| 7    | Translator, then a language checker, per language | The language file and a verdict                                                                                                   |

- **Two rounds of fixes at most.** A "no" on sources or safety is final after two rounds. A kit that still fails is held
  back (`draft: true`) and reported.
- **A fix round** keeps a copy of the earlier version beside the new one, so the checkers can see what changed. When
  two checkers' fixes cannot both hold, safety decides over classroom and language, and sources decides on any sentence
  of fact.
- **Order of languages:** French, English, Persian, then Spanish and Arabic. English kits carry US programme lines,
  Persian kits the grade 6 lessons.
- **Translation adapts:** local examples, the reader's own country first, "Day 1…" instead of week days.
- **Into English,** the English checks of the eight kits found the same slips. A line is heard once and cannot be read
  again:
  - "without a screen", not "screen-free", which names a day without screens as the goal (record: my-day);
  - one word for one thing through a kit: "the box" is the token box, a cell on a sheet is a "square", the pot is a
    "cup"; two words read as two things (records: class-challenge, my-attention);
  - a spoken line never leaves a verb without its object ("circle what you like", not "circle"; "stop the game", not
    "stop") (records: my-sleep, hard-to-stop, my-eyes-and-outdoors);
  - "the World Health Organization", not "WHO", in a line read aloud: heard, "WHO" is "who";
  - the printed claim wording first, then the spoken bridge ("Nearsighted, or short-sighted, means…"), so the teacher
    says the word the sheet prints;
  - nothing the French does not have: the checkers passed the French file, and the translation is tied to its hash.
- **Research** requests never carry the project's or the owner's name. A site that refuses automated reading is left
  alone. A fact that could not be opened is not printed.
- What the checks of the first kit find becomes a rule on this page.

## Review record

One page per kit: `docs/classroom/reviews/<key>.md`. It follows the article record (`docs/editorial/playbook.md` →
Record), with the kit's own checks. `content:check` refuses a kit that is not a draft unless its record is a file with a
**Sources** row and a **Safety** row whose verdict is `pass` and whose Text is the current hash of the French file. The
error prints the hash it expects. Change a word of the French file and both checkers read it again.

```markdown
# <key>

## Brief

- **Kind and ages:** session, 6 to 12
- **Big idea and skill:** …
- **Claims:** sleep-need, screens-in-bedroom
- **Programme lines to quote:** …

## Sources

| Source                                | What was read | Supports                          |
| ------------------------------------- | ------------- | --------------------------------- |
| [Programme, class, year](https://...) | page          | The wording quoted in `programme` |

(Claims are sourced in classroom.yml; list here only what the kit adds, such as programme pages.)

## Problems

(round 1, SAFETY: "the sentence". Why. What to write instead. Fixed or not.)

## Open points

(Notes left without a change, and questions for the volunteer teachers who try the kit.)

## Verdicts

| Check         | Verdict | Text | By  | Date |
| ------------- | ------- | ---- | --- | ---- |
| Writer        |         |      |     |      |
| Script        | pending |      |     |      |
| Sources       | pending |      |     |      |
| Safety        | pending |      |     |      |
| Classroom     | pending |      |     |      |
| Print         | pending |      |     |      |
| Translator en |         |      |     |      |
| Language en   | pending |      |     |      |
```

- **Text:** the hash of the file that was checked, from `npm run classroom:hash -- <key>` (it prints one per language).
  A "Language" row takes its own language's, every other row the French file's. Change a word and the verdict no longer
  counts.
- **A verdict names the hash of the file it was given,** not a later one. Any edit after a verdict, even a checker's own
  replacement applied word for word, needs a confirmation on the new hash by the same three roles: sources, safety and
  classroom for the French file; sources, safety and language for a translation. A verdict on an earlier text says
  nothing about the words that changed.
- **Open points:** questions to put to the teachers who try the kit go here, never in the kit. Kit text is printed for
  the class, and a word changed there changes the hash.
- **By:** the writer and each checker differ; so do the translator and the language checker.
- **Verdict:** `pass`, `fail` or `pending`. One row per check; old rounds go under Problems.

## Sources

The studies and texts behind the rules above, as cited in the research notes:

- Burrows 2017: <https://www.emerald.com/insight/content/doi/10.1108/HE-10-2016-0044/full/html>
- Byrne 2009: <https://doi.org/10.1080/03634520802226444>
- Communication Matters 2026: <https://www.communicationmatters.org.uk/aac-and-screen-time-0-5-years/>
- Deci 1999: <https://doi.org/10.1037/0033-2909.125.6.627>
- DfE 2023: <https://www.gov.uk/government/publications/teaching-online-safety-in-schools/teaching-online-safety-in-schools>
- Éduscol, enfants en danger: <https://eduscol.education.gouv.fr/4974/enfants-en-danger-comment-les-reperer-que-faire>
- Hingle 2010: <https://pubmed.ncbi.nlm.nih.gov/20462509/>
- Jeong 2012: <https://pmc.ncbi.nlm.nih.gov/articles/PMC3377317/>
- Jones 2021: <https://pmc.ncbi.nlm.nih.gov/articles/PMC8447784/>
- Lai 2025: <https://pmc.ncbi.nlm.nih.gov/articles/PMC12351200/>
- Lubans 2011: <https://pubmed.ncbi.nlm.nih.gov/21676153/>
- Nathanson 2004: <https://doi.org/10.1111/j.1460-2466.2004.tb02631.x>
- Peters 2013: <https://doi.org/10.1080/17437199.2012.703527>
- Petrosino 2013: <https://pubmed.ncbi.nlm.nih.gov/23862186/>
- Robinson 1999: <https://doi.org/10.1001/jama.282.16.1561>
- Salmon 2005: <https://pubmed.ncbi.nlm.nih.gov/15668218/>
- Turner 2024: <https://pmc.ncbi.nlm.nih.gov/articles/PMC11259014/>
- Van Voorhis 2011: <https://doi.org/10.1177/1932202x1102200203>
- Vansteenkiste 2005: <https://doi.org/10.1111/j.1467-8624.2005.00858.x>
- Vik 2015: <https://pmc.ncbi.nlm.nih.gov/articles/PMC4380348/>
- Watson 2017: <https://pubmed.ncbi.nlm.nih.gov/28841890/>
