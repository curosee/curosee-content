---
name: content-writing
description: How to write or edit a CuroSee article, page, activity or pocket-aid card as a file - frontmatter, headings the app recognises, footnote sources, links, images, AI residue, checklist. The voice, formats and evidence rules are in docs/editorial/editorial-line.md. Use before drafting, rewriting or reviewing any content in this repo.
---

# Content writing

**Read `docs/editorial/editorial-line.md` first.** It says what to write: voice, five formats, evidence, what every article has. This skill says how to put it in a file. For anything that touches a child's safety, use `docs/editorial/playbook.md` → Safety checklist.

## The file

`content/articles/<slug>/index.<locale>.md`. Copy this; unknown fields fail.

```markdown
---
translationKey: <slug>
title: Is Snapchat safe for a 13-year-old?
description: 120-160 characters that answer the question on their own.
date: "2026-12-16"
updated: "2026-12-16"
author: curosee-team
category: parental-education
sourceLocale: en
translation:
  status: source
draft: true
draftReason: New article, being checked
---

The moment, then the answer, in 40-60 words.

## A heading that fits only this article

A fact with its source.[^1] A link to [the family agreement](/print/family-agreement-blank).

## Try this offline

**The name of it** (10 minutes, ages 4 and up, paper and a pen)

1. ...
2. ...

## When to get help

(sentences from docs/editorial/help-wording.md)

This article is general information, not medical advice. If you are worried about your child, talk to your doctor or a qualified professional.

[^1]: Author A, Author B (2025). Title. *Journal*, 1(2), 3-4. https://doi.org/...
```

- **Not in English?** If the brief names another source language, it is `sourceLocale` and the file's name.
- **`category`:** `screen-exposure` (what screens do), `parental-education` (rules, phones, safety, apps), `research-findings`, `screen-time-alternatives` (screen-free ideas, printables).
- **`tags`, `faq`, `image`:** leave out unless the brief asks.
- **The medical line** goes at the end of health and safety articles only.
- **No `#` heading** in the body: the title is the H1.

## Sources

- Every footnote has an `https://` link. Open it before citing it. Title, authors and year must match. A DOI that opens another paper is an invented source.
- Prefer reviews and official guidelines, from the last 10 years. Cite the abstract if the paper is paid for.
- A site that refuses you is left alone: no retry, no posing as a browser. Use another source or cut the claim.
- All hours-by-age guidance comes from `content/guidelines/screen-time.yml`, with the body and the year.

## Links

Locale-free paths only: `/articles/<slug>`, `/tools/...`, `/courses/...`, `/printables/...`, `/print/<id>`. The exact ones are in the editorial line → What only CuroSee has. Nothing else counts. Not `/pages/help`: it isn't published.

## Images

Optional. WebP in `media/articles/<slug>/`, 1 MB at most, free licence, no identifiable child. Calm and ordinary, no "zombie child lit by a screen". `imageAlt` is then required: what is shown, 125 characters at most.

## AI residue: none

`REF [^`, `【...】`, "As an AI", "Certainly!", "I hope this helps", "In conclusion", links to a chat, pasted HTML, odd control characters, `[Insert statistic]`, the same point made three times.

## Other kinds of content

- **Pages** (about, legal): no offline step. Legal pages keep their `[PLACEHOLDERS]` for the owner.
- **Activities** (`content/activities/`): 3-6 short steps, household materials, no screen. Rules: README → Offline activities.
- **Pocket-aid cards:** 120 characters a side, one action per card.

## Before you commit

```
- [ ] First paragraph: the moment and the answer, 40-60 words, makes sense alone
- [ ] Format and length of the brief; headings that fit only this article
- [ ] Every fact has a source I opened; everything else is said as our view
- [ ] Try this offline: time, ages, what you need, 2-4 steps
- [ ] A link to a tool, course or printable
- [ ] Safety checklist, if the subject is sensitive
- [ ] npm run content:check has nothing about my file
```
