---
name: course-authoring
description: Rules for writing and editing CuroSee courses in the public repo curosee/digital-wellbeing-courses - YAML and Markdown structure, IDs, the fields the app parser reads, reserved lesson labels, module challenges and badges, offline actions and printables, citations and statistics, age guidance alignment and crisis resources. Use when adding or changing a course, module, lesson or challenge, when fixing course facts, or when reviewing a course PR.
---

# Course authoring

Courses live in **curosee/digital-wellbeing-courses** (public, base branch `master`). Pushing to `master` triggers the CuroSee sync, so **merging publishes**: every change goes through a PR. That repo's `CLAUDE.md`, `agents.md` and `CONTRIBUTING.md` describe the schema and tone; this skill adds the CuroSee-wide rules (evidence, safety, offline actions, translation readiness). Voice and safety rules are the same as in `content-writing`.

## Structure

```
courses/<NN>_<slug>/
  <NN>.yml            # metadata: id, slug, title, subtitle, persona, level, goals, modules, lessons, gamification
  <NN>_<slug>.md      # full text: # Course, # Module N, ### Lesson N, labels, exercises, challenge, resources
```

- Pathways and IDs: parent `p1-p3`, self `s1-s3`, youth `y1-y3`, supporter `h1-h3`. Module `p2-m3`, lesson `p2-m3-l2`, challenge `p2-m3-ch1`. Never renumber published IDs: user progress is keyed on them.
- Module 1 of every course is `is_free_without_login: true`.
- **Fields the app parser reads** (`src/lib/course-source-parser.ts` in the app): module `summary` and `estimated_time_minutes` (not `subtitle`/`estimated_minutes`), lesson `summary`, `challenge`. For the course description the parser uses a Markdown overview, then the YAML `description`, then the goals list. Give every course a YAML `description` (2-3 sentences, 150-300 characters, benefit-led); TASK-019 adds the missing ones. If you change a key name, change the parser in the app repo in the same release.
- 4-5 lessons per module, 5-10 minutes of reading each, 30-50 minutes per module.

## Lesson anatomy (Markdown)

```markdown
### Lesson 2: What Your Brain Needs First

**Learning Goal:** One sentence, starting with a verb.

Body: short paragraphs, one idea each, plain language, "you".

**Exercise:** One concrete action or reflection the learner can do today, ideally offline.

**Key Takeaway:** One or two sentences that stand alone.
```

- `**Learning Goal:**`, `**Exercise:**` and `**Key Takeaway:**` are **reserved labels**: exactly this spelling and casing, colon inside the bold. The app replaces them with localized labels, so translations must keep the English token. Variants like `**Learning goal**:` break localization.
- Every lesson has an exercise. Prefer offline exercises (paper, conversation, a walk, a family routine) over app-based ones.

## Module challenges and badges

- Every module has one challenge (`challenge.id`, `title`, `description`) and one badge (`gamification.badges[]` with `module_id`, `code`, `label`, `description`).
- A challenge is a 5-7 day offline experiment: what to do, how to track it (paper is fine), and a short reflection at the end ("keep / adjust / change").
- Write challenge options as a short list in the Markdown so they can become tick-boxes on the fridge tracker printable (catalog PR-11 in the app review `visuals.md`). Structured fields (`challenge.options[]`, `trackDays`, per-module `printables`) are proposed in `visuals.md` §4.4; use them only once the parser supports them.
- XP rules stay `lesson_read: 5`, `exercise_completed: 10`, `challenge_completed: 15`.

## Evidence and citations

- **No statistic without a primary source.** A number in a lesson needs an inline attribution (who, year) and an entry in the course's `## Course Resources` section with a DOI, PubMed link or official URL. Open each link and check title, authors and year.
- Unsourced numbers found by the launch review must be cited or removed, never "softened" into a vaguer number: for example "148% rise in basic phone sales", "reduce symptoms by 47%", "77.6% of adolescent females", "142 checks a day", "your brain is 75% water". Qualitative wording is fine: "structured plans tend to work better than willpower alone".
- Name frameworks correctly: the 5 C's is guidance from the AAP Center of Excellence on Social Media and Youth Mental Health (https://www.aap.org/en/patient-care/media-and-children/center-of-excellence-on-social-media-and-youth-mental-health/5cs-of-media-use/); there is no "AAP 2024 guideline review". Gaming disorder is an ICD-11 diagnosis; everything else is "problematic screen use".
- Books (Lembke, Haidt, Eyal...) are opinions and syntheses, not evidence for a number. Cite the underlying study when you use a number.
- Every course has a `## Course Resources` section listing the studies and guidelines actually cited, not only books.

## Age guidance and safety

- All age-based screen guidance follows `content/guidelines/screen-time.yml` in curosee/curosee-content: name WHO (2019/2020), AAP (2026) and the French commission (2024) with their own positions. Do not say "WHO and AAP agree" and do not use the AAP 2016 18-month split as current advice.
- Crisis content: never a single country's number as if universal. Use: "If someone is in immediate danger, call your local emergency number (112 in Europe, 911 in North America). Find a free, confidential helpline in your country at https://findahelpline.com." US numbers (988, Crisis Text Line) may follow as labelled examples. Supporter courses (h1-h3) need a "When to get help now" section.
- No diagnosis, medication or supplement advice; no shaming of children, teens, parents or the person being supported.

## Translation readiness

The app machine-translates courses into fr, es, ar and fa during sync and stores them in its database. Write so that translation works:
- Short sentences, no idioms, no culture-specific references (holidays, school grade names, currencies) unless the lesson is about them.
- Keep the reserved labels exact. Keep lesson summaries in the YAML short (they become meta descriptions).
- Avoid ASCII art, tables wider than 4 columns and emojis.

## Workflow

1. Branch from `master`: `fix/<topic>` or `content/<topic>`.
2. Edit the `.yml` and `.md` together; keep IDs and the schema.
3. Validate the YAML parses and IDs match between files (the repo's checks or `python3 -c "import yaml; yaml.safe_load(open('courses/.../NN.yml'))"`).
4. PR to `master` with: what changed, why, sources opened, and the checklist below. Do not merge your own PR.

## Checklist

```
- [ ] IDs unchanged (or new IDs follow the convention); module 1 free without login
- [ ] module summary + estimated_time_minutes set; lesson summaries short
- [ ] reserved labels spelled exactly: **Learning Goal:** **Exercise:** **Key Takeaway:**
- [ ] each lesson has an exercise; each module a 5-7 day offline challenge and badge
- [ ] every number has an inline attribution and a resolving source in Course Resources
- [ ] age guidance matches screen-time.yml; no "WHO and AAP agree"
- [ ] crisis wording international, US numbers only as labelled examples
- [ ] no shaming, fear framing, diagnosis or supplement advice
- [ ] translatable: short sentences, no idioms, no emojis
- [ ] YAML parses; PR to master, not merged by the author
```
