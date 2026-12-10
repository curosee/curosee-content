---
name: content-writing
description: House style and safety rules for writing or editing CuroSee articles, pages, activities and pocket-aid cards for parents and families. Covers voice, reading level, child-safety and medical-claim rules, no fear-mongering, the required structure (answer first, key takeaways, an offline next step and a printable suggestion in every piece), citations that resolve, and removing AI residue. Use before drafting, rewriting, triaging or reviewing any content in this repo.
---

# Content writing

CuroSee helps families find a healthier balance with screens. Readers are mostly parents, often tired and worried, reading on a phone. Health topics affect their decisions about children, so search engines treat this content as YMYL ("your money or your life"). Write so a parent can trust it, understand it in one read and do something tonight.

Related rules: `content/guidelines/screen-time.yml` (all age guidance), `content/guidelines/crisis-resources.yml` (help numbers), `content/guidelines/glossary.yml` (terms), skills `seo-geo` and `content-translation`. The frontmatter schema is defined in the app review `cms.md` §3.2 and enforced by `npm run content:check`; this skill does not change it.

## Voice

- **Warm, calm, practical.** Like a well-informed friend, not a lecturer. "You" for the reader, "your child" or "your teen" for the child.
- **We never shame and we never fear-monger.** Screens meet real needs: rest, connection, learning, fun. The aim is balance, not elimination.
- **Strengths first.** Start from what the family already does well.
- **Honest about uncertainty.** "Research suggests", "studies link X with Y" (association), never "screens cause" unless a source shows causation.
- **No absolutes** ("never", "always", "every child") unless a source says so.
- **Brand:** always "CuroSee". No emojis in body text.

| Avoid | Write instead |
|---|---|
| The dangers of screens for children | How screens affect young children, and what helps |
| Screen addiction is destroying our kids | Some children find it hard to stop. Here is why, and what you can do |
| Your child is addicted | Your child may be struggling to switch off |
| Blue light ruins sleep | Screens close to bedtime can push sleep later, mostly because of what we watch |
| Experts agree that... | WHO (2019) recommends... The AAP (2026) suggests... |

Use "problematic screen use". "Gaming disorder" is an ICD-11 diagnosis made by a professional: name it only in that clinical sense, never as a label for a reader's child.

## Reading level

- Plain language, about 12-14 years reading age. English target: Flesch Reading Ease 60 or more.
- Sentences of 20 words or fewer on average. One idea per paragraph, 1-3 sentences.
- Explain every technical term in the same sentence ("dopamine, a brain chemical linked to motivation, ...").
- No idioms or culture-bound jokes. They break in translation.
- Other locales: the same plain level, not a literal copy (see `content-translation`).

## Required structure (articles)

Title and `description` live in frontmatter. The body follows this order:

1. **Answer first** (40-60 words). The first paragraph answers the question in the title, on its own, without "In this article we will...". It must still make sense when quoted alone by a search or answer engine.
2. **`## Key takeaways`**: 3-5 bullets, each a complete sentence.
3. **Body sections**: H2s phrased the way parents ask ("How much screen time is OK for a 4-year-old?"). Short lists over long paragraphs. Show disagreements as `screen-time.yml` → `presentation` says.
4. **`## Try this offline`**: one concrete offline next step. Include: what to do (2-4 numbered steps), how long it takes, the ages it suits, what you need (ideally nothing). It must be doable tonight or this weekend, free, at home or outside.
5. **Printable suggestion**: one line at the end of "Try this offline" that names a printable that helps, for example "Print the 14-day sticker chart to track it together." Link to `/printables` or to `/printables/<id>` once the item exists in the app's printables registry (TASK-038). Use the catalog IDs in the app review `visuals.md` §4.2 (PR-01 ... PR-23) in the PR description so the app team can wire it.
6. **`## When to get help`** (only where relevant: distress, sleep problems, aggression, self-harm, bullying, abuse). Point to a professional, then to the local help block. Never paste phone numbers by hand; they come from `crisis-resources.yml`.
7. **Sources** as GFM footnotes (`[^1]` in the text, `[^1]: ...` at the end).
8. **Disclaimer** line for health topics: "This article is general information, not medical advice. If you are worried about your child, talk to your doctor or a qualified professional."

FAQ goes in the frontmatter `faq` field (3-5 questions); the app renders it visibly and emits FAQPage JSON-LD. Do not repeat it in the body. Headings use the exact strings in `glossary.yml` → `headings`.

Other content types:
- **Pages** (about, legal): no takeaways or "Try this". Legal texts keep `[PLACEHOLDERS]` until a human fills them.
- **Activities** (`content/activities/`): 3-6 short imperative steps, common household materials only, minutes, age bands. No screens needed to do them; only the `offlineNudge` may mention putting devices away. Under-3s: nothing that fits through a toilet-roll tube, no cords, active supervision. Water, heat, knives, roads, dark and sun need a `safetyNote`. No open flames, alcohol or pork. Field rules: README → "Offline activities".
- **Pocket-aid cards**: 120 characters or fewer per card side (front and back, enforced by `content:check`), one action per card.

## Evidence and citations

- Every number, statistic and research claim has a source: a DOI (`https://doi.org/...`), a PubMed link, or an official URL (WHO, AAP, a national health agency). Add the year.
- **Open every link before you cite it.** The page must load and its title, authors and year must match your citation. A DOI that resolves to a different paper is a fabricated citation: remove it.
- Prefer systematic reviews, meta-analyses and official guidelines over single studies; prefer recent (last 5-10 years) unless citing a guideline.
- No "a recent study shows" without a footnote. No invented quotes, testimonials, case studies or "Claire, mother of two" stories. Composite examples are allowed only when labelled ("For example, imagine a family where...").
- **All age-based screen guidance comes from `content/guidelines/screen-time.yml`.** Do not cite AAP 2016 as current. Do not invent daily limits for ages 5 and over.
- If you cannot find a source for a claim, cut the claim or rewrite it as practical advice ("Many families find that...").
- Paywalled sources are allowed when a free abstract exists; link the DOI.

## Child safety and medical claims

- No diagnosis ("your child has ADHD / is addicted / is depressed"). Describe behaviours and suggest a professional.
- No medication, supplement, diet or device recommendations as treatment. No "cures".
- Self-harm, suicide, eating disorders, abuse, sextortion, grooming: calm wording, no method details, no graphic description, and the help block (`When to get help`) every time.
- Children's privacy in examples: no real child names, photos, schools or locations. No advice that involves secretly reading a teen's messages without discussing trust and safety trade-offs.
- Parental-control and monitoring advice: age-appropriate, transparent to the child, and paired with conversation.
- Products and apps: describe categories, not endorsements. No affiliate links.

## AI residue (must be zero)

Remove before committing. `content:check` will also flag most of these:

- `REF [^`, `[^n^]`, `【...】`, `citeturn`, "As an AI language model", "I hope this helps", "Certainly!", "In conclusion,"
- Links to `chat.openai.com`, `chatgpt.com`, `gemini.google.com`, `claude.ai` or any private conversation
- Pasted UI markup: `data-*` attributes, `class="..."`, `sr-only`, `text-token-*`, `<div>` wrappers
- Control characters (`\x02`, `\x19`) or mojibake instead of apostrophes
- Unfilled brackets like `[Insert statistic]` (legal `[PLACEHOLDERS]` excepted)
- Off-topic paragraphs, keyword stuffing, the same point repeated in three sections
- Hotlinked images from third-party CDNs; images belong in `media/<type>/<key>/`

## Images

- Self-hosted WebP in `media/articles/<key>/`, 1 MB or less. Calm, real-life scenes; no "zombie child lit by a screen" stock.
- `imageAlt` is required when `image` is set: describe what is shown, in the page language, 125 characters or fewer, no "image of".
- Credit and licence noted when the source requires it.

## Checklist (paste into the PR description)

```
- [ ] Answer-first opening (40-60 words) answers the title on its own
- [ ] Key takeaways (3-5 full sentences)
- [ ] H2s phrased as real questions; one idea per paragraph; reading ease target met
- [ ] Try this offline: steps, minutes, ages, materials; doable tonight
- [ ] Printable suggested (catalog ID in PR description)
- [ ] When to get help (if the topic needs it), numbers from crisis-resources.yml only
- [ ] Every number/claim has a footnote; every link opened and matches (title, authors, year)
- [ ] Age guidance matches content/guidelines/screen-time.yml; bodies named with year
- [ ] No fear framing, no labels, no diagnosis, no medical/supplement advice
- [ ] No AI residue; no invented quotes or testimonials
- [ ] Image is local WebP with alt text in the page language
- [ ] Health disclaimer present where relevant
- [ ] npm run content:check passes
```

## Example opening

> **Is screen time before bed bad for kids?**
>
> Screens close to bedtime can push sleep later, mostly because exciting content and the urge to keep going keep children alert. Light plays a smaller part. Ending screens about an hour before bed and charging devices outside the bedroom are simple changes that help most families.[^1]
>
> ## Key takeaways
> - Most of the effect comes from what children watch and how long, not from blue light alone.
> - ...
