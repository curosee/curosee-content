---
name: course-authoring
description: Where the rules for CuroSee courses live, and what this content repo adds to them. Course lessons follow the standard, format, playbook and rubric of the course repo curosee/digital-wellbeing-courses (docs/standard.md, docs/format.md, docs/playbook.md, docs/rubric.md), not the article rules here. This skill covers only how articles link to courses and the shared guidelines courses must agree with (screen-time.yml, crisis-resources.yml, the help wording). Use when a task touches a course, a course link in an article, or a guideline that courses also use.
---

# Course authoring

Courses are not written in this repo. They live in **curosee/digital-wellbeing-courses**, and their second edition has its own binding rules there. **A course lesson follows the course repo's standard, format and playbook**, not the editorial line or the file model of this repo.

| In the course repo | What it settles |
| --- | --- |
| `docs/standard.md` | The editorial line and the safety rules: the eight rules, the six lesson formats, evidence labels, voice, the register of each pathway, the bar for publishing |
| `docs/format.md` | The file format: layout, IDs, `catalog.yml`, `course.yml`, a lesson's front matter and reserved headings, figures, translations, every check of `npm run check` |
| `docs/playbook.md` | How a course is produced and checked: roles and their prompts, the safety checklist, records, publishing, taking a lesson down |
| `docs/rubric.md` | The scoring grid |

Start with `agents.md` in that repo. While the second edition is being written, these files are on its branch `edition-2`.

The first-edition format (one `.yml` and one `.md` per course, the `**Learning Goal:**`, `**Exercise:**` and `**Key Takeaway:**` labels) is replaced. Do not write to it, and do not copy rules from it. `npm run content:check` here does not read courses, and the skills `content-writing` and `content-translation` are for articles and pages, not lessons. Course translations are files in the course repo (`docs/format.md` → Translations).

## What this repo adds

### How articles link to courses

- An article links to a course as `/courses/<slug>`, without a locale. `<slug>` is the `slug` in the course's `course.yml`.
- The courses an article may count as its link to "a tool, course or printable" are those named in the `leads_to` column of `docs/editorial/plan.csv` (`docs/editorial/editorial-line.md` → What only CuroSee has).
- When a course changes its slug, the old one goes under `aliases` in its `course.yml` and the site redirects it. Links here keep working; new articles use the current slug.
- The first module of a course opens without an account. Say no more than that about access.

### Guidelines that courses must agree with

They stay in this repo, and the site reads them from here.

- **`content/guidelines/screen-time.yml`**: what WHO (2019/2020), the AAP (2026) and the French commission (2024) say about screens by age. A lesson gives no hours of its own (standard → Evidence). When it shows a body's advice, with its name and year, it says what this file says. If a source card in the course repo disagrees with this file, one of them is wrong: settle it from the source and correct that one.
- **`content/guidelines/crisis-resources.yml`**: the only place where help-line and emergency numbers live. A lesson, like an article, carries none.
- **The help wording.** `docs/editorial/help-wording.md` here and `docs/help-wording.md` in the course repo hold the same fixed sentences in five languages. Articles put them under `## When to get help`; course lessons under `## Get help`. Change the sentences in both repos together.

## Before you open a pull request

```
- [ ] Lesson text, IDs, files and checks: done in the course repo, under its docs, not here
- [ ] A course link in an article is /courses/<slug>, and the course is in plan.csv (leads_to)
- [ ] Age guidance in a lesson matches screen-time.yml, with the body and the year
- [ ] No help-line or emergency number; the fixed sentences, word for word
- [ ] No claim that a person or an expert reviewed a text
```
