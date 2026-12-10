# Human review guide

Most CuroSee content is drafted and translated by AI agents. Agents check schema, links and checklists. People check what machines can't be trusted with: whether the content is true, safe, kind and natural. This page says what a human reviewer looks at and how to record it. It takes 10-20 minutes for a typical article.

## When a human review is required

| Change | Who | Before |
|---|---|---|
| New or rewritten health/safety piece (sleep, mental health, crisis, bullying, abuse, age guidance) | Editor, ideally a qualified professional for clinical claims | `draft: false` |
| Translation moving from `machine` to `reviewed` | Fluent reader of that language | setting `reviewed` |
| Legal pages, About page | Owner (and ideally a lawyer for legal pages) | publishing |
| `content/guidelines/*.yml` (screen time, crisis resources, glossary) | Owner or editor; a professional for screen-time positions | merge |
| Anything the agent marked "could not verify" | Editor | merge |

## What to check

### 1. Truth
- Open 2-3 cited sources at random, plus every source behind a number. Does the source say what the text says? Same authors, year, title?
- Age guidance matches `content/guidelines/screen-time.yml`. Bodies are named with their year. No "experts agree".
- No claim feels too precise to be true ("77.6%", "47% in six months") without a source you opened.

### 2. Safety
- No diagnosis, no medication or supplement advice, no "cure".
- Sensitive topics (self-harm, abuse, eating disorders, sextortion) are calm, contain no method details and include the help block.
- Help numbers are right for the reader's country (from `crisis-resources.yml`), never a US number presented as local.
- Advice about monitoring children respects their age and trust.

### 3. Tone
- Would a tired, worried parent feel respected? No shame, no fear headlines, no labels for children or parents.
- Reads easily on a phone: short paragraphs, plain words, the answer comes first.
- The "Try this offline" step is realistic tonight, free, and suits the ages given.

### 4. Language (translations)
- Sounds like it was written in this language, not translated. Examples and units are local.
- Glossary terms are used. Nothing important was added or dropped compared with the source.
- `ar`/`fa`: text reads right to left without broken punctuation or stray Latin; Persian uses ی/ک and correct half-spaces.

### 5. Authenticity
- No invented quotes, testimonials, experts or credentials. Examples are labelled as examples.
- No leftover AI phrases ("As an AI...", "Certainly!", "In conclusion,"), no strange markup.

## How to record the review

- Approve the PR in GitHub with a short comment: what you checked, which sources you opened, and the locales you reviewed.
- For translations, change `translation.status` to `reviewed` yourself (or ask the agent to, quoting your approval), and note your name or handle in the PR.
- If something is wrong, request changes and quote the exact sentence. Agents fix and ask again.

## When to stop and escalate to the owner

- A claim that could cause harm if wrong and you cannot verify it.
- A legal question (privacy, children's data, copyright of an image).
- A help resource you are unsure about.
