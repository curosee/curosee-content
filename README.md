# CuroSee content

Articles, pages, guidelines, offline activities and printable card content for [curosee.com](https://curosee.com),
in English, French, Spanish, Arabic and Persian.

- **Edited by** AI agents (via pull requests) and human editors (via Sveltia CMS on `editor.curosee.com`).
- **Published by** the CuroSee app, which reads this repository at build time. Merging to `main` publishes.
- **Rules** for writing, translation, SEO and GEO/AEO: see [AGENTS.md](AGENTS.md) and `.claude/skills/`.

## Layout

```
content/
  articles/<key>/index.<locale>.md   # key = translationKey = URL slug (ASCII kebab-case)
  pages/<key>/index.<locale>.md      # about, privacy, terms, cookie, legal-notice
  authors/<key>/index.<locale>.md
  guidelines/                        # sources of truth (e.g. screen-time.yml) with citations
  activities/                        # offline activity catalog
  pocket-aids/                       # printable card sets
  taxonomies/                        # categories, tags (labels per locale)
media/
  articles/<key>/…                   # images, WebP, ≤ 1 MB each
  pages/<key>/…
scripts/                             # migration and validation tooling
```

Locales: `en`, `fr`, `es`, `ar`, `fa` (RTL: `ar`, `fa`). A missing locale file means "not translated yet".

## License

Content © CuroSee, all rights reserved unless stated otherwise. Printable materials may be printed and shared
free of charge for personal, family and classroom use. Tooling in `scripts/` is MIT licensed.
