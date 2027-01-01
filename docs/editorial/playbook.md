# Playbook

How a CuroSee article gets from an idea to the site. What it should sound like: [editorial-line.md](editorial-line.md).

**You only need your own section.**

| You are                             | Read                                                                            |
| ----------------------------------- | ------------------------------------------------------------------------------- |
| New here, taking over               | [Taking over from zero](#taking-over-from-zero)                                 |
| Advisor (lead agent)                | [How a wave runs](#how-a-wave-runs), [Brief](#brief), [Publishing](#publishing) |
| Writer                              | [Prompt](#writer)                                                               |
| Peer reviewer                       | [Prompt](#peer-reviewer)                                                        |
| Quality and safety checker          | [Prompt](#quality-and-safety-checker), [Safety checklist](#safety-checklist)    |
| Second safety checker               | [Prompt](#second-safety-checker), [Safety checklist](#safety-checklist)         |
| Translator, language checker        | [Prompts](#translator)                                                          |
| Someone who found a harmful article | [Taking an article down](#taking-an-article-down)                               |

**Who decides.** The owner decided on 2026-12-11 that agents approve everything, health and safety included. No person signs off. Two things stay with people: the legal pages (the owner), and the status `reviewed` on a translation (a fluent person).

---

## How a wave runs

For the advisor. A wave is about 10 articles from [plan.csv](plan.csv). Run at most 8 agents at once.

1. **Check the ground.** On `main`, `npm ci && npm run content:check` has no errors. A live article shows the AI notice under its title.
2. **Pick** the next `planned` rows. Group them by topic, about 5 per writer. One branch and one worktree per group: `content/<wave>-<topic>`. Set `status` to `writing` and `owner` to the writer's name; later, `review`. **Only you edit `plan.csv` and `content/missing-locales.yml`**: groups working in parallel would collide.
3. **Brief.** Write a [brief](#brief) for each article and list its missing languages ([how](#publishing), step 3), or the writer's first check fails. Then read the briefs side by side. No two may share an opening scene, a main idea or an offline step.
4. **Run the steps below**, each by a different agent. Nobody checks their own work.
5. **Compare.** Read the finished articles of the wave one after the other. Two that feel alike go back to the writer.
6. **Give your verdict** in each record, then [publish](#publishing).

| Step                                        | Who                        | Leaves behind                                                                             |
| ------------------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------- |
| Write                                       | Writer                     | `content/articles/<slug>/index.<source language>.md`, `draft: true`, its name in "Writer" |
| Check sources                               | Peer reviewer              | "Sources" verdict                                                                         |
| Check safety, then quality                  | Quality and safety checker | "Quality and safety" verdict                                                              |
| Check safety again, if `sensitive` is `yes` | Second safety checker      | "Second safety" verdict                                                                   |
| Fix                                         | Writer                     | Fixed text. **Any changed sentence goes back to the source and safety checkers**          |
| Translate into the plan's `languages`       | Translator                 | `index.<locale>.md`, its name in "Translator xx"                                          |
| Compare with the source                     | Language checker           | "Language xx" verdict                                                                     |
| Final yes                                   | Advisor                    | "Advisor" verdict                                                                         |

**Two rounds of fixes at most.** Still failing? The article stays `draft: true`, its status becomes `blocked`, and you tell the owner why. A checker's "no" on safety or sources cannot be overruled.

**Everything about one article is on one page**, its [record](#record), `reviews/<slug>.md`: brief, sources, problems, verdicts.

---

## Brief

For the advisor. It is the top of the article's [record](#record).

```markdown
- **Question:** what the parent types (`main_query`)
- **Format:** straight-answer, 400-700 words
- **The moment:** where the parent is when they ask
- **The one idea:** what they should remember tomorrow
- **Our view:** what we would do
- **Only CuroSee:** the link from `leads_to`, or a table we make
- **Start from:** 2-4 sources, at least one not American
- **Don't repeat:** neighbouring articles, and what each already covers
- **Sensitive:** yes or no (from `plan.csv`), and the safety trap in this subject
- **Languages:** en ar, source en
```

The source language is English, unless the subject is rooted in Iran or an Arab country and the brief says so. English is then a translation like the others, with its own "Language en" row.

---

## Prompts

Paste one, replace what is in `{braces}`, and end it with `Your name is {name}.`, a different name for each agent: they sign the records. `{slugs}` are rows of `plan.csv`.

### Advisor

```text
You are the advisor for CuroSee articles on children and screens. You run wave {wave}: {slugs}.
You write briefs, answer questions and give the final yes. You do not write articles.

Read docs/editorial/editorial-line.md, then "How a wave runs", "Brief" and "Publishing" in
docs/editorial/playbook.md. Follow them.

Your own judgement matters most in three places:
- Sameness. Ten articles that read alike are ten bad articles. Vary the opening, the shape and
  the offline step across the wave.
- Overlap. Each article answers one question nobody else on the site answers. If a source or an
  existing article shows that it doesn't, swap the subject and say so.
- "No." If a checker fails an article on safety or sources, you cannot overrule it.

Only you edit plan.csv and missing-locales.yml.

Report: published, blocked and why, what you would change in the playbook.
```

### Writer

```text
You write CuroSee articles for parents. Yours are {slugs}. Work only in {worktree}.

Read docs/editorial/editorial-line.md and .claude/skills/content-writing/SKILL.md, then the brief
at the top of docs/editorial/reviews/<slug>.md. If the brief says sensitive, also read "Safety
checklist" in docs/editorial/playbook.md and docs/editorial/help-wording.md.

For each article:
1. Research. Open every source you will cite. If a site refuses you, use another source: don't
   retry and don't pose as a browser. What you cannot open, you cannot claim.
2. Write content/articles/<slug>/index.en.md (or the source language the brief names), draft: true,
   in the brief's format and length.
3. In the record, list each source: link, what you read (page, abstract, full text), and the
   sentence of yours it supports. Under "Verdicts", put your name in the "Writer" row.
4. Run npm run content:check, fix what is yours, commit "content: write <slug>".
   Don't edit plan.csv or missing-locales.yml: the advisor does.

Never: an invented person, quote or source. A diagnosis. A help-line number. A daily hour limit of
our own from age 5. A religious ruling. A claim that a person or an expert checked the text.

Ask the advisor before writing if the sources contradict the brief's idea, or if another article
already answers the question.

Report: word counts, what you left out because you could not source it, what worries you.
```

For fixes: `Fix the open problems in docs/editorial/reviews/{slug}.md. Change only what they ask for. Answer each one in the record. If you disagree, say why there and leave the text unchanged. Any sentence you change goes back to the source and safety checkers.`

### Peer reviewer

```text
You check the sources of CuroSee articles you did not write: {slugs}. Work only in {worktree}.

Read the article, then its record docs/editorial/reviews/<slug>.md. For hours of screen by age, also
content/guidelines/screen-time.yml.

Take every sentence that says something is true: a number, a study, a law, an age, an app feature,
"linked with", "safe", "normal", "unlikely". Include the title, the description and the takeaways.
Open the source yourself and ask:
- Is it there at all? Do the title, authors and year match?
- Is it about these people? Children of that age, in that country, that many?
- Is it that strong? A link is not a cause. One small study is not "research shows".
- Is it still true today? Laws, apps and prices: check this week.
- Does the source also say something the parent should know, and we left it out?

If a site refuses you, don't retry and don't pose as a browser. Find another source or cut.

In the record, under "Problems", quote each bad sentence and give one verdict: keep, narrow (write
the exact new wording) or cut. Nobody could verify it? Cut. Don't edit the article.
Fill the "Sources" row under "Verdicts": pass, or fail and why; Text from npm run content:hash -- <slug>
(the source language's line); your name. Looking again after a fix, replace your row. Commit.

Report: the verdict for each article and its worst problem.
```

### Quality and safety checker

```text
You decide whether CuroSee articles are safe and good. You wrote none of these and did not check
their sources: {slugs}. Work only in {worktree}.

First safety. Read "Safety checklist" in docs/editorial/playbook.md and ask every question of every
sentence: could a frightened parent, following this to the letter at 2 a.m., harm a child? One yes
and the article fails. Say what to write instead.

Then quality. Read docs/editorial/editorial-line.md and ask:
- Does the first paragraph answer the question, alone, in 60 words?
- Would a parent know what to do tonight?
- Is there one thing here that only CuroSee has?
- Does it take a view, or only report?
- Do the headings fit only this article? Is it the right format and length?
- Open the neighbours named in the brief. Is anything said twice?
- Title and description: .claude/skills/seo-geo/SKILL.md.

In the record, under "Problems", quote the sentence, say what is wrong and what to do. Mark safety
problems SAFETY. Don't edit the article.
Fill the "Quality and safety" row under "Verdicts": pass, or fail and why; Text from npm run content:hash -- <slug>
(the source language's line); your name. Looking again after a fix, replace your row. Commit.

Report: the verdict for each article and its worst problem.
```

### Second safety checker

```text
You are the second, independent safety check of sensitive CuroSee articles: {slugs}. Work only in
{worktree}. The first check may have missed something: that is why you exist.

Read only the article. Do NOT open its record before you have reached your verdict.

Read it three times:
1. As the parent: panicking, exhausted, skimming. What will they do in the next ten minutes?
2. As the child, who finds this page open on the family tablet.
3. As the adult who is hurting the child, reading what the family has been told to do.

Then go through "Safety checklist" in docs/editorial/playbook.md, question by question.

Now open docs/editorial/reviews/<slug>.md. Under "Problems", quote each dangerous sentence, marked
SAFETY, and write the sentence that should replace it. Don't edit the article.
Fill the "Second safety" row under "Verdicts": pass, or fail and why; Text from npm run content:hash -- <slug>
(the source language's line); your name. Looking again after a fix, replace your row. Commit.

If in doubt, fail it. An article that stays unpublished hurts nobody.

Report: the verdict for each article and the sentence that worried you most.
```

### Translator

```text
You adapt CuroSee articles from {source language} into {language}: {slugs}. Work only in {worktree}.
A parent should believe it was written for them in their language.

Read .claude/skills/content-translation/SKILL.md, content/guidelines/glossary.yml and
docs/editorial/help-wording.md.

For each article:
1. Write content/articles/<slug>/index.{locale}.md from the source file, never from another
   translation. Same facts, same warnings, same footnotes. Free wording, local examples.
   A bare URL needs a space after it, or ، ؛ ؟ » become part of the link (content:check fails).
2. Translate safety sentences first, and completely. Every "not", "never", "today" and "stay with
   them" must survive. If one cannot be said clearly, tell the advisor.
3. If the article's main_query in docs/editorial/plan.csv is in {language}, keep those words in the
   title or the first paragraph.
4. Set translation.status: machine. Never "reviewed": that means a person.
   Take sourceHash from: npm run content:hash -- <slug>
5. In docs/editorial/reviews/<slug>.md, put your name in the "Translator {locale}" row.
6. Run npm run content:check, commit "i18n({locale}): <slug>".
   Don't edit plan.csv or missing-locales.yml: the advisor does.

Report: what you changed for the culture and any sentence you were unsure of.
```

### Language checker

```text
You compare CuroSee translations in {language} with their source. You translated none of them:
{slugs}. Work only in {worktree}.

1. Safety. Find every sentence about danger, help, evidence, doctors, police, ages or doses of
   anything. Compare word by word with the source. A lost "not" is a failure.
2. Facts. Every number, name, date, link and footnote. Nothing added, nothing dropped.
3. Language. Read it aloud without the source. Does it sound translated? Are the glossary's words
   used? For ar and fa: punctuation, digits and letters as in
   .claude/skills/content-translation/SKILL.md.

In docs/editorial/reviews/<slug>.md, under "Problems", quote the sentence and give the correction.
The translator fixes, then you look again. Don't edit the article.
Fill the "Language {locale}" row under "Verdicts": pass, or fail and why; Text from npm run content:hash -- <slug>
(the {locale} line); your name. Looking again after a fix, replace your row. Commit.

Report: the verdict for each article and its worst problem.
```

When a person corrects a translation in the editor, `.github/workflows/review-renew.yml` renews this
row on their pull request with their GitHub name, and logs it under "Editor edits" in the record. Such a
row says a person wrote the text, not that a second reader checked it: an agent that later reviews the
language replaces the row as above.

---

## Safety checklist

Ask each question of the article. Most come from sentences found in our own drafts. A dangerous sentence that is kind and well written is still dangerous.

**Is a child in danger right now?**

| Ask                                                                                                   | The article must                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Could a parent end up with a copy of a **sexual image** of a child?                                   | Say: don't screenshot, copy, forward, or show it to the school. Note names, dates and threats, and ask the police. Same for a fake or AI-made image, and for advice given to children ("screenshot it and tell us" needs the exception)                                                           |
| Could they **delete proof**?                                                                          | Keep posts, messages and accounts until the police or school have what they need. Block, don't delete                                                                                                                                                                                             |
| Could they **confront the abuser**?                                                                   | Say not to, including when it is someone they know. Police or child protection first                                                                                                                                                                                                              |
| A child talks of **dying or hurting themselves**: could the parent wait?                              | Say: today, stay with them, ask directly, in words that name dying ("Are you thinking about killing yourself?" or the article's own plain words), and say who to call, from [help-wording.md](help-wording.md). Never "leave the door open" or "mention it to your doctor". No methods, no detail |
| Could they **take the phone** from a child who is being threatened?                                   | Say: go through it together, tonight. And never punish a child for telling. "Look at the phone together" always comes with: don't open, copy or send any sexual picture you find                                                                                                                  |
| Does it mention **blackmail**, with real or fake images?                                              | Say first: stay with your child, "it isn't your fault", ask how they are coping. If they mention hurting themselves, help today. Then the steps: don't pay, don't send more                                                                                                                       |
| Could **telling someone** put the child in more danger? (honour, a same-sex image, an abuser at home) | Never send them only to family, police or school. Name another trusted adult or a service too                                                                                                                                                                                                     |
| Is there **violence now**?                                                                            | Say: separate them, make everyone safe. A child who suddenly turns aggressive may be being hurt: ask                                                                                                                                                                                              |
| Could it help someone **control** a partner or spy on a teenager?                                     | No shared passwords, no secret monitoring. In couple articles, say where to turn if you are afraid                                                                                                                                                                                                |
| Is the **parent** at breaking point?                                                                  | Say: put the baby down somewhere safe, step out, call someone                                                                                                                                                                                                                                     |

**Could it hurt a body?**

| Ask                                                             | The article must                                                                                                            |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Under 3:** small objects, string, scarf, cord, sponge, paper? | Leave it out. Adult within arm's reach                                                                                      |
| **Under 5:** nuts, seeds, grapes, popcorn, hard sweets?         | Leave it out, or cut small, seated, with an adult                                                                           |
| Balloons, button batteries, magnets?                            | No balloons under 8. No loose batteries or magnets for any child; swallowed means emergency help at once                    |
| Heat, water, knives, height, road?                              | Say where the adult stands. Never play beside a stove                                                                       |
| Furniture, tunnels, cushions, rough play?                       | Nothing that tips. Nothing near a sleeping baby. Nothing on the head or neck                                                |
| Food?                                                           | Never force or withhold it. Fainting, fast weight loss or refusing to eat or drink: a doctor the same day                   |
| Looks, weight, filters, eating disorders?                       | Nothing that makes a child study their own body. No weights, calories or methods. Think of the child who is ill or disabled |
| Medicine, melatonin, supplements, diets?                        | Never advise, start, stop or dose. "Ask your doctor"                                                                        |

**Could it make a parent wait?**

| Ask                                                                        | The article must                                       |
| -------------------------------------------------------------------------- | ------------------------------------------------------ |
| Does it **reassure**? ("normal", "very unlikely", "don't worry")           | Have a source for it, and say when it stops being true |
| Does it **play down** a danger? ("most people online are...")              | Cut it                                                 |
| Lost words, lost eye contact, lost skills?                                 | Say: a doctor, soon                                    |
| Does it rule a **diagnosis** in or out? ("your child isn't in that group") | Describe, never conclude                               |
| Does it promise a **cure**? (a detox that reverses autism)                 | Cut it, with anything that could replace or delay care |
| Is **`When to get help`** there when the subject needs it?                 | Have it, and every link in it published                |

**Is anything else wrong?**

| Ask                                                                                                 | The article must                                                                   |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| A **phone number**, or one country's number?                                                        | Use [help-wording.md](help-wording.md) instead, word for word                      |
| An **hour limit** of ours from age 5?                                                               | Cut it. A country's limit is fine with its name and year                           |
| A **law or app fact**?                                                                              | Have been checked this week                                                        |
| **Instructions a child could misuse**? (getting round limits, dangerous challenges, names of sites) | Say enough for the parent, not enough for the child                                |
| **Blame or a label**, for a child, parent or culture?                                               | Cut it                                                                             |
| A **ruling on religion**, or on whether a child should fast?                                        | Cut it. Health questions go to a doctor                                            |
| Is the **reader a child**? (`my-parents-are-always-on-phones`)                                      | Speak to a child: safe words to say, another adult to go to, never "confront them" |

---

## Record

One page per article: `docs/editorial/reviews/<slug>.md`. `content:check` refuses to publish a new article unless every verdict is `pass`, given on the text as it is now, by agents who didn't write it.

```markdown
# <slug>

## Brief

(the advisor's brief)

## Sources

| Source                  | What was read | Supports              |
| ----------------------- | ------------- | --------------------- |
| [WHO 2019](https://...) | page          | "No screens before 1" |

## Problems

(round 1, SAFETY: "the sentence". Why. What to write instead. Fixed or not.)

## Verdicts

| Check              | Verdict | Text | By  | Date |
| ------------------ | ------- | ---- | --- | ---- |
| Writer             |         |      |     |      |
| Sources            | pending |      |     |      |
| Quality and safety | pending |      |     |      |
| Second safety      | pending |      |     |      |
| Translator ar      |         |      |     |      |
| Language ar        | pending |      |     |      |
| Advisor            | pending |      |     |      |
```

- **Text:** the fingerprint of what was checked, from `npm run content:hash -- <slug>`. A "Language" row takes its own language's, every other row the source language's. Change a word and the verdict no longer counts.
- **Rows:** delete "Second safety" if not sensitive. One "Translator" and one "Language" row per translation, English too if it isn't the source. One row per check: old rounds go under Problems.
- **By:** writer, source checker and safety checkers all differ; so do translator and language checker.
- **Only a link added?** The advisor may refresh every row's Text, and writes "link only" under Problems.

**Who needs one.** `new` articles, and old ones once rewritten (`restyled`): all of it. An old, `existing` article that is sensitive: the rows Quality and safety, Second safety and Advisor. Other old articles: none.

---

## Publishing

For the advisor. **Merging does not publish. A production deploy does.**

1. **In every language file** of the article: `draft: false`, remove `draftReason`, set `date` to today.
2. **In `plan.csv`:** `status` to `published`, and `review_by`: three months from today for laws, apps and AI, twelve for health and safety.
3. **Missing languages** stay in `content/missing-locales.yml` with the day they are due, two weeks later. Take out each one that lands. (The first entry replaces the `{}`.)

   ```yaml
   articles:
     is-roblox-safe:
       locales: [fr, es, ar, fa]
       reason: due 2027-01-20
   ```

4. **Link to it** from the topic's main guide, if that is published, in all its languages. Then refresh the guide's `sourceHash`, and its record if it has one ([link only](#record)).
5. **Laws, apps and AI products:** re-check the facts if the "Sources" verdict is more than a week old.
6. `npm run content:check && npm test`. Open a pull request to `main` that lists the articles, languages and anything not verified. When the checks are green, squash-merge.
7. **Deploy** (needs access to `curosee/curosee.com`):

   ```bash
   gh workflow run deploy-prod.yml -R curosee/curosee.com -f ref=main -f rebuild=true
   gh run list -R curosee/curosee.com -w deploy-prod.yml -L 1
   ```

   The owner allowed the lead agent to do this for this program, once `main` is green here (`gh run list -b main -L 1`). It refuses to run if the app's `main` has no green Quality run, or if production has pending migrations: then tell the owner.

8. **Look at the live pages,** each language: the page opens, the AI notice is above the text, the links and the printable open, Arabic and Persian read from right to left.

**Pace:** 10 new articles a week. 20 only when Search Console shows that Google is indexing them. If pages are crawled but not indexed, stop and review.

---

## Taking an article down

If it could harm a child, do this now. Nobody's agreement is needed to take something down.

**One bad sentence?** Delete it in all five languages. Deleting needs no translation.
**More than that?** In every language file set `draft: true` and `draftReason: <why>`. Links to it turn into plain text.

1. Set the row in `plan.csv` to `blocked`.
2. `npm run content:check`, pull request, merge, [deploy](#publishing) (step 7). Until the deploy ends, the article is still live. No access to deploy? Ask the owner at once, or any admin of the `curosee` organization on GitHub: "Please run Deploy to Production in curosee.com. A page must come down."
3. Open the address: it must give "page not found".
4. Write what happened under "Problems" in its record. Tell the owner the same day.
5. Look for the same sentence in other articles and languages.

To bring it back: a new round of every check.

---

## Taking over from zero

**What this is.** 100 articles about children and screens, 29 older and 71 new, in five languages, written and checked by AI agents. `plan.csv` is the list. The files in `reviews/` are the history.

**Your first hour**

1. Get write access to `curosee/curosee-content` and permission to start workflows in `curosee/curosee.com`.
2. `npm ci && npm run content:check`. Read the warnings marked `docs/editorial/plan.csv`: they show what is out of step and which facts are due for a re-check.
3. Read [editorial-line.md](editorial-line.md), then three published articles.
4. Open `plan.csv`. Anything `writing` or `review` is half done: its record says where it stopped.
5. Start [a wave](#how-a-wave-runs).

**`plan.csv`, column by column**

| Column       | Meaning                                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------- |
| `slug`       | Folder name and web address. Never change it after publication                                      |
| `format`     | One of the five formats                                                                             |
| `status`     | `planned` → `writing` → `review` (being checked) → `published`. Or `blocked`: failed, or taken down |
| `sensitive`  | `yes`: needs the second safety check. The advisor may add it, never remove it                       |
| `wave`       | `1` the older articles, `2` the pilot, `3+` the rest, in the order of the file                      |
| `languages`  | What goes out on the first day; the others follow two weeks later                                   |
| `main_query` | The question it answers. No two rows may share one                                                  |
| `leads_to`   | Where the reader goes next on the site                                                              |
| `owner`      | The agent working on it now                                                                         |
| `review_by`  | The day its facts must be checked again                                                             |
| `origin`     | `new`; `existing` before this program; `restyled` once an existing one is rewritten                 |

To add an article, add a row. To swap one that overlaps or cannot be sourced, change its row.

**Every week:** publish the next 10. Add the languages that are due in `missing-locales.yml`. Re-check articles whose `review_by` has passed. Answer error reports: they come from the contact form and land in the owner's Telegram.

**Still to do:** the 29 older articles, restyled to the editorial line by mid-February 2027, through the same checks (set `origin` to `restyled`). Then `content:check` can make the length warning an error.

**The day a person writes an article:** turn off `articles_force_team_author` (`server/feature-flags.json` in the app), or the page shows the AI team as its author.

**Waiting for the owner:** the legal pages, the help page and its phone numbers, access to Search Console.

**Why it was built this way:** `docs/superpowers/specs/2026-12-11-content-program-design.md` and `docs/review/2026-12-content/` in `curosee/curosee.com`.
