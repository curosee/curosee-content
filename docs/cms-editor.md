# CuroSee editor (Sveltia CMS on editor.curosee.com)

Human editors change articles, pages, authors, pocket aids and offline activities in a web editor, [Sveltia CMS](https://sveltiacms.app/), served as a small static site at `https://editor.curosee.com` (decision-006). Every save becomes a pull request in this repository. Nothing reaches the website until the pull request is merged on GitHub, after `content:check` passes and a person reviews it.

- Code: [`editor/`](../editor/). Configuration: [`editor/public/config.yml`](../editor/public/config.yml).
- Owner setup: [section 3](#3-owner-setup-one-time). Editors: [section 5](#5-guide-for-editors). Maintainers: [section 6](#6-maintenance).

## 1. How it fits together

```text
editor.curosee.com (static files: Sveltia CMS + config.yml, strict CSP)
   │  1. "Sign In with GitHub" opens a popup
   ▼
cms-auth.curosee.com (sveltia-cms-auth, a Cloudflare Worker) ── GitHub App "CuroSee Editor"
   │  2. returns a GitHub user token (8 hours, refreshed automatically), valid only for curosee/curosee-content
   ▼
api.github.com ── 3. the browser reads the repo and, on Save, pushes a branch cms/<collection>/<key> and opens a draft PR
   ▼
GitHub: content:check + Editor workflows run on the PR ── a reviewer merges ── the app rebuilds with the new content
```

## 2. Security model and choices

| Topic | Choice | Why |
| --- | --- | --- |
| Origin | Own subdomain, never the app origin | Sveltia keeps the GitHub token in the browser's `localStorage`. A script on the same origin as the app (an XSS, a third-party tag) could read it. |
| CMS code | `@sveltia/cms` pinned to an exact version in `editor/package.json`, installed with `npm ci` from the lockfile (sha512-verified) and bundled by Vite into `/assets/*` | No CDN at runtime: the CSP only allows scripts from the editor's own origin. |
| Subresource Integrity | `index.html` loads the entry script with a `sha384` `integrity` attribute (Vite plugin in `vite.config.mjs`); `npm run check:dist` verifies it | Protects the entry point against tampering on the host or a cache. The lazy chunks come from the same origin and were built from the same verified packages. |
| CSP | `default-src 'none'`; scripts `'self'` (+ `'wasm-unsafe-eval'` for the HEIC/PDF decoders); network only to `api.github.com`, `www.githubstatus.com` and the auth Worker; images only from the editor, `blob:`/`data:` and GitHub avatars; `frame-ancestors 'none'` | The editor cannot load or send anything elsewhere. Set in `editor/public/_headers` (Cloudflare Pages / Netlify), `editor/deploy/Caddyfile` (Docker image) and `editor/deploy/nginx.conf`; `npm run check` fails when the three differ or when the policy is loosened. |
| Search engines | `X-Robots-Tag: noindex`, `<meta name="robots">`, `robots.txt` disallowing everything | The editor is a tool, not content. |
| Sign-in | GitHub App + **sveltia-cms-auth** Worker | Recommended: see below. |
| Publishing | `publish_mode: editorial_workflow` and `publish: false` on every collection | Every save is a pull request. Merging happens on GitHub, where `content:check` runs. |
| Deleting | `delete: false` | Removing a published entry needs a redirect: do it by pull request. |
| Preview pane | Off | It would not look like the site; the second pane shows another language instead. |
| Stock photos, external media libraries, AI translation in the editor | Off | Each needs more origins in the CSP and sends content or keys to third parties. |

**Sign-in options (researched December 2026, Sveltia CMS 5.7.0):**

- **GitHub PKCE (no server): not possible.** Sveltia lists PKCE for GitHub as unimplemented, because GitHub does not support client-side PKCE for single-page apps. It only works for GitLab.
- **sveltia-cms-auth Worker + GitHub App (recommended, used here).** Free Cloudflare Worker, one small service. The GitHub App is installed on `curosee/curosee-content` only, so tokens cannot touch other repositories, and user tokens expire after 8 hours (refreshed automatically for up to 6 months of inactivity). `ALLOWED_DOMAINS` limits it to `editor.curosee.com`.
- **Sveltia CMS Additions.** A newer Worker with a Durable Object, user accounts and roles for editors without GitHub accounts. More moving parts than we need while editors have GitHub accounts.
- **Access token sign-in.** Kept for the owner as a fallback (fine-grained token, this repository only, with an expiry). Turn it off by setting `auth_methods: [oauth]` in `config.yml`.

## 3. Owner setup (one time)

You need: admin on the `curosee` GitHub organisation, the Cloudflare account that holds the `curosee.com` zone, and the Coolify server. Allow about 45 minutes.

### 3.1 Deploy the auth Worker

1. Open <https://github.com/sveltia/sveltia-cms-auth> and click **Deploy to Cloudflare Workers** (or clone it and run `npx wrangler deploy`). Keep the name `sveltia-cms-auth`.
2. In Cloudflare → **Workers & Pages** → `sveltia-cms-auth` → **Settings** → **Domains & Routes** → **Add** → **Custom domain**: `cms-auth.curosee.com`. Cloudflare creates the DNS record and the certificate.
3. Leave the variables for step 3.3.

### 3.2 Create the GitHub App

1. Open <https://github.com/organizations/curosee/settings/apps/new>.
2. Fill in:
   - **GitHub App name:** `CuroSee Editor` (must be unique on GitHub; 34 characters at most).
   - **Homepage URL:** `https://editor.curosee.com`
   - **Callback URL:** `https://cms-auth.curosee.com/callback`
   - **Expire user authorization tokens:** checked. **Request user authorization (OAuth) during installation:** unchecked. **Enable Device Flow:** unchecked.
   - **Webhook:** uncheck **Active**.
   - **Repository permissions:** Contents **Read and write**, Pull requests **Read and write**, Metadata **Read-only** (set automatically). Everything else **No access** (in particular Workflows and Administration).
   - **Where can this GitHub App be installed?** Only on this account.
3. **Create GitHub App**. Copy the **Client ID**. Under **Client secrets**, click **Generate a new client secret** and copy it (shown once; do not paste it anywhere else).
4. In the app's sidebar, **Install App** → **Install** next to `curosee` → **Only select repositories** → `curosee/curosee-content` → **Install**.

### 3.3 Configure the Worker

Cloudflare → `sveltia-cms-auth` → **Settings** → **Variables and Secrets** → add:

| Name | Value | Type |
| --- | --- | --- |
| `GITHUB_CLIENT_ID` | the Client ID | Text |
| `GITHUB_CLIENT_SECRET` | the client secret | **Secret** |
| `ALLOWED_DOMAINS` | `editor.curosee.com` | Text |

**Deploy**. If you used another Worker URL than `https://cms-auth.curosee.com`, change `backend.base_url` in `editor/public/config.yml` and the `connect-src` origin in `editor/public/_headers`, `editor/deploy/Caddyfile` and `editor/deploy/nginx.conf` in one pull request (`npm --prefix editor run check` fails if they disagree).

### 3.4 DNS for editor.curosee.com

Cloudflare → `curosee.com` → **DNS** → **Add record**: name `editor`, **the same proxied `A` records as `curosee.com`** (one per address), never the Coolify server's own address. No certificate step: Cloudflare connects to the same edge as for the app (app repo `docs/INFRA_RUNBOOK.md` §4.3).

For this hostname, make sure Cloudflare does not inject scripts the CSP would block: no Rocket Loader, no automatic Web Analytics beacon, no Email Address Obfuscation (Rules → Configuration Rules, hostname `editor.curosee.com`, if any of these is on for the zone).

### 3.5 Coolify service

The editor is deployed like the app: Coolify builds it, but **the app repo's pipeline decides when and which commit**. Its **Deploy Editor** workflow (`curosee/curosee.com`, `.github/workflows/deploy-editor.yml`) runs on the `curosee-prod` runner, pins the Coolify application to a commit of this repo's `main`, deploys it through the Coolify API, waits, and smoke-tests `editor.curosee.com`. The **Editor** workflow here requests that deploy after its checks pass on a push to `main` that changed `editor/` (section 6). Content changes need no editor deploy: the editor reads content from GitHub.

The repository is public, so no deploy key is needed. Create the application in the **same Coolify team as the production app**, so the production API token (`COOLIFY_API_TOKEN_PROD`) can deploy it.

1. Coolify → the production project → **New Resource** → **Public Repository** → `https://github.com/curosee/curosee-content`, branch `main`.
2. **Build Pack:** `Dockerfile`. **Base Directory:** `/editor`. **Dockerfile Location:** `/Dockerfile`. **Ports Exposes:** `80`.
3. **Domains:** `https://editor.curosee.com`.
4. **Auto Deploy: off** (Advanced). The pipeline deploys instead, so only commits that passed the checks on `main` go live.
5. **Healthcheck:** enabled, path `/version.json`, port `80` (the image also declares a Docker `HEALTHCHECK` on the same path).
6. **Rollback:** keep at least 5 images.
7. Save, but do not deploy from Coolify yet. Copy the application's UUID (last part of its URL, `.../application/<uuid>`).
8. In `curosee/curosee.com` → Settings → Secrets and variables → Actions, add the secret **`COOLIFY_EDITOR_APP_UUID_PROD`** = that UUID. `COOLIFY_API_URL` and `COOLIFY_API_TOKEN_PROD` already exist for the app.
9. `curosee/curosee.com` → Actions → **Deploy Editor** → Run workflow from `main` (content ref `main`). Tick **skip the sign-in check** only if the Worker of 3.1-3.3 is not ready yet.

What a deploy does: it sets the application's *Git Commit SHA* to the content commit and its build variable `CONTENT_REF` to the same SHA (the Dockerfile writes it to `/version.json`), starts the build, waits until Coolify reports it finished, then runs the smoke test. A redeploy from the Coolify UI rebuilds the commit the pipeline pinned last; to deploy the tip of `main` by hand, run **Deploy Editor** (or set the commit back to `HEAD` in Coolify).

The image builds the site with `npm ci && npm run build` and serves `dist/` with Caddy and the headers from `deploy/Caddyfile`.

Alternatives: Coolify's **Static** build pack (build command `npm ci && npm run build`, publish directory `dist`, base directory `/editor`, and paste `editor/deploy/nginx.conf` as the custom nginx configuration), or **Cloudflare Pages** (root directory `editor`, build command `npm ci && npm run build`, output `dist`; it applies `_headers` itself). Neither writes `/version.json`, so the **Deploy Editor** pipeline only works with the Dockerfile.

### 3.6 Check the deployment

The editor is behind Cloudflare Access (app repo `docs/INFRA_RUNBOOK.md` §4.9). Plain `curl` calls to `editor.curosee.com` get the Access login redirect: add `-H "CF-Access-Client-Id: …" -H "CF-Access-Client-Secret: …"` with the service token, from a shell that does not log it. The `cms-auth.curosee.com` check needs no token.

The **Deploy Editor** run checks this for you and lists every check in its summary: the expected commit in `/version.json`; every security header of `editor/public/_headers` sent unchanged; only same-origin scripts whose bytes match their `integrity` hash, and nothing injected by Cloudflare; `config.yml` identical to the deployed commit; `robots.txt`; and that the sign-in Worker redirects to GitHub for `editor.curosee.com` and refuses other sites. By hand:

```bash
curl -s https://editor.curosee.com/version.json
curl -sI https://editor.curosee.com/ | grep -iE 'content-security-policy|x-robots-tag|strict-transport'
curl -s https://editor.curosee.com/robots.txt
curl -sI 'https://cms-auth.curosee.com/auth?provider=github&site_id=editor.curosee.com' | grep -i '^location: https://github.com/login/oauth/authorize'
```

Then open `https://editor.curosee.com`, click **Sign In with GitHub**, authorise **CuroSee Editor**, and check that the collections load. Open an article, change nothing, and close it.

### 3.7 Protect `main` (recommended, free for public repositories)

Branch protection is not available for private repositories on the free plan, but `curosee-content` is public, so rulesets are free. Settings → **Rules** → **Rulesets** → **New branch ruleset**: target `main`; enable **Restrict deletions**, **Block force pushes**, **Require a pull request before merging** (1 approval if you have a second reviewer, otherwise 0), **Require status checks to pass** (`content:check` only: the editor check runs only on pull requests that touch `editor/`, `content/`, `schema/` or `scripts/lib/`, so requiring it would block every other pull request; it still has to pass where it runs). The app repo's `docs/INFRA_RUNBOOK.md` §4.7 has the same ruleset as an API call. Add yourself to the bypass list for emergencies. Without this, editors with Write access can push to `main` with git directly, outside the CMS.

### 3.8 Invite editors

Editors need a GitHub account (with two-factor authentication; you can require it in the organisation settings).

1. `curosee/curosee-content` → **Settings** → **Collaborators and teams** → **Add people** → the editor's GitHub username → role **Write**. They become an outside collaborator of this repository only, with no access to `curosee/curosee.com` or other repositories.
2. Send them `https://editor.curosee.com` and [section 5](#5-guide-for-editors). On first sign-in GitHub asks them to authorise the **CuroSee Editor** app.
3. To remove someone: same page → **Remove**. Their token stops working for the repository at once. They can also revoke the app under GitHub → Settings → Applications → Authorized GitHub Apps.

Read-only people cannot sign in (Sveltia needs Write). Reviewers who only comment on pull requests do not need the editor.

## 4. What is configured

| Collection | Files | Notes |
| --- | --- | --- |
| Articles | `content/articles/<key>/index.<locale>.md` | Create allowed, delete off. Per-entry media in `media/articles/<key>/`. Filters: drafts, published. Groups: category, author. |
| Pages | `content/pages/<key>/index.<locale>.md` | Fixed set (About, legal pages): no create or delete in the CMS. |
| Authors | `content/authors/<key>/index.<locale>.md` | Real people only, with their agreement. |
| Pocket aids | `content/pocket-aids/<key>/index.<locale>.yml` | 6 fixed sets × 8 cards; key, code and card ids are read-only; cards cannot be added, removed or reordered. Mirrors `schema/pocket-aid-set.schema.json` (TASK-023). |
| Classroom kits | `content/classroom/<key>/index.<locale>.yml` | Kits arrive by pull request ([docs/classroom/standard.md](classroom/standard.md)): no create or delete in the CMS, which corrects text only. French is the source. Pupil blocks are typed (`say`, `fact`, `draw`, `write`, `choose`, `goal`, `track`). Which parts a kit has depends on its kind, enforced by `content:check`. Mirrors `schema/classroom.schema.json`. Until the first kit lands, the editor check warns that the folder does not exist yet. |
| Offline activities | `content/activities/<id>/index.<locale>.md` (frontmatter only, no body) | Mirrors `schema/activity.frontmatter.schema.json` (TASK-023): translated title, summary, 3-6 steps, offline nudge and safety note; shared ages, duration, setting, season, occasions, energy, who, preparation, supervision, skills, materials, hazards, pictogram and screen-use pairing. *What you need* offers the keys of `content/taxonomies/materials.yml`: add a new material there first, then to the config (`npm run check` compares them). |

- **Languages:** `en` (default), `fr`, `es`, `ar`, `fa`, `pt` (Brazilian Portuguese), one file per language (`i18n.structure: multiple_files`). `ar` and `fa` panes render right to left. New entries start in English only (`initial_locales: [en]`); other languages are added from the language menu or by the translation agents.
- **Per-field language rules:** text is per language (`i18n: true`); keys, dates, category, author, tags, cover image, aliases and the activity classification are shared (`sync`, editable in any pane and copied to all); pocket-aid codes, icons, age bands and card ids are `duplicate` (edited in English only, read-only elsewhere). The WordPress origin (`legacy`) is informational, read-only and kept per language (`i18n: true`), so a translation without it is valid and a save never copies the English value into it.
- **Validation mirrors the schemas in `scripts/lib`:** required fields, lengths (article title 200, description 300, SEO title 70, pocket-aid card front 120 / back 120, activity summary 30-180, step 220), list sizes (8 cards, 3-6 steps), patterns (keys, `/media/` paths, https links, plain-text card lines), option lists (categories and materials from `content/taxonomies/`, translation status, locales, icons, age bands, activity vocabularies).
- **Output:** empty optional fields are left out (`omit_empty_optional_fields`), because the schemas reject `null` and `""`. No `default` on optional fields: Sveltia would write it into existing entries on save.
- **Media:** uploads are converted to WebP (quality 80, 2000 px at most), file names slugified to lowercase ASCII, 1 MB maximum for the converted file (a 10 MB PNG photo became a 0.5 MB WebP in testing), saved to `media/<collection>/<key>/` and referenced as `/media/<collection>/<key>/<file>.webp`. SVG cannot be chosen.
- **Rich text:** bold, italic, links, headings 2-4, lists, quotes, tables and images. No H1, no code, no image captions or linked images (they would be written as HTML, which `content:check` rejects). Footnotes such as `[^1]` survive editing; to add new ones, switch the body to **Markdown** mode.
- **Commits:** `content(<Collection label>): add|update <key>` (Sveltia uses the singular label, for example `content(Article): update screen-time-before-bed`, plus `+N` when it saves several language files) on branch `cms/<collection>/<key>`, opened as a draft pull request with Sveltia's workflow labels.

## 5. Guide for editors

1. Go to `https://editor.curosee.com` and click **Sign In with GitHub**.
2. Pick a collection, open an entry. The left pane is English; the right pane shows another language (switch it with the language menu). Fields marked `*` are required. The counters show the length limits.
3. **Save** creates or updates your pull request on GitHub. The status menu at the top shows *Draft*, *In review* or *Ready*. There is no Publish button: a reviewer merges the pull request on GitHub after the automatic checks pass. Merging does not publish: the site updates at the app's next production deploy.
4. **New article:** fill in the English version first (title, description, URL key, category, text). The URL key becomes the address and the folder name and never changes after the first save. The other five languages must exist before the pull request can pass `content:check`: the translation step adds them, or the reviewer lists them in `content/missing-locales.yml` with a reason.
5. **Translations:** set *Translation status* honestly. Only a fluent person sets *checked*, and fills in *Checked by*. Read [human-review.md](human-review.md) and [editorial-policy.md](editorial-policy.md).
6. **Hide a language version:** turn on *Draft* in that language and say why in *Why it is a draft*.
7. **Images:** landscape, ours or freely licensed, no identifiable children. Always write the image description (alt text) in every language.
8. **Offline activities:** steps start with a verb; only household items from the list; add a safety note whenever water, heat, sharp items, food, roads or the dark are involved. `content:check` enforces the safety rules.
9. **Pocket aids:** plain text only (no Markdown, links or line breaks), short enough for a printed card. Every language must be ready, because a deck is printed as a whole.

If something looks wrong, close the entry without saving. Nothing changes on the site until a reviewer merges.

## 6. Maintenance

```bash
cd editor
npm ci
npm test               # unit tests of the checks
npm run check          # config vs Sveltia schema, content schemas, content files, headers
npm run build          # dist/
npm run check:dist     # SRI and built files
npx playwright install chromium   # once
npm run smoke          # headless browser test against a mock of the GitHub API
npm run preview        # http://localhost:4173 with the production headers
```

The **Editor** workflow (`.github/workflows/editor.yml`) runs all of this on pull requests that touch `editor/`, `content/`, `schema/` or `scripts/lib/`.

**Deploying a change to the editor.** Merge the pull request. On the push to `main`, the **Editor** workflow runs the same checks, asks the GitHub API whether `editor/` changed, and if so requests **Deploy Editor** in `curosee/curosee.com` with the `APP_DEPLOY_TOKEN` secret that already starts the app's content deploys ([DEPLOY_TRIGGER.md](DEPLOY_TRIGGER.md)). To redeploy without a change, run **Editor** by hand on `main` with *deploy* ticked, or **Deploy Editor** in the app repo. To roll back, run **Deploy Editor** with an older commit of `main` as content ref (the trigger bot cannot do that, only a person). If **Deploy Editor** fails, the previous container keeps serving; the run summary names the failed check.

- **Security advisories, weekly:** check <https://github.com/sveltia/sveltia-cms/security/advisories> every week (`gh api repos/sveltia/sveltia-cms/security-advisories --jq '.[] | select(.state=="published") | "\(.severity) \(.vulnerabilities[0].patched_versions) \(.summary)"'`) and upgrade as soon as one covers the pinned version. Sveltia ships fixes often: 5.7.0, pinned here until 2027-01-01, was covered by 13 advisories, 6 of them medium (stored XSS in the rich text editor, unreviewed changes through the Editorial Workflow). The Calidy editor follows the same rule and the same version.
- **Upgrading Sveltia:** `npm install --save-exact @sveltia/cms@<version>`, read the release notes, then `npm run check`, `npm run build`, `npm run check:dist` and `npm run smoke`. The check validates `config.yml` against the JSON schema shipped with the installed version; the smoke test signs in, opens an article, checks the right-to-left pane, edits and saves, and fails if the saved files change anything but the edit or if the CSP blocks something.
- **Changing a content schema** (`scripts/lib/schema.mjs`, then `npm run schema:build`): change `editor/public/config.yml` in the same pull request. `npm run check` lists every difference (missing or unknown field, required flag, options, lengths, patterns) and every content key the config does not define.
- **Local editing without the Worker:** on `npm run preview`, use **Sign In Using Access Token** with a fine-grained token (this repository only, Contents and Pull requests read/write, short expiry), or **Work with Local Repository** to edit your clone directly (Chromium browsers).
- **Allowing in-editor AI translation:** add the provider's API origin (for example `https://api.anthropic.com`) to `connect-src` in the three header files and to `ALLOWED_CONNECT` in `editor/scripts/lib/policy.mjs`. Each editor then stores their own API key in the browser. Off by default.

## 7. Known limits

- **Not verified end to end:** the GitHub sign-in through the Worker and the GitHub App, and the Coolify deployment, need the owner's accounts. The deploy image was built and run locally: it serves `/version.json` with the build's `CONTENT_REF`, reports healthy, and passes the **Deploy Editor** smoke test (`.github/scripts/smoke-editor.mjs` in the app repo), which also fails on a loosened CSP or a wrong commit. They were checked against Sveltia's and sveltia-cms-auth's documentation. Locally verified: the config loads in headless Chromium under the production CSP with no violations; with a mock of the GitHub API serving this repository, the collections list the real entries, an article opens with all languages, the Arabic pane renders right to left, a title edit and a body edit (footnotes included) save to a branch and a draft pull request without changing anything else, a new article is written in the schema's format, and an uploaded PNG is converted to a 2000 px WebP under `media/articles/<key>/`. Against the open TASK-023 branches, a pocket-aid set and an activity (including emptying a list the schema allows to be empty) were saved and pass those branches' `content:check`. `content:check` passes on the files the CMS wrote, apart from the expected missing-language errors for the new article.
- **YAML formatting on first save:** Sveltia rewrites the frontmatter of every language file of an entry it saves. It writes dates unquoted (`date: 2024-02-22`) and quotes strings with `'` only where needed, while the migrated files use `"`. The data does not change (`content:check` and the app parse YAML with the core schema, where dates stay strings, see `scripts/lib/frontmatter.mjs`), but the first CMS save of an entry shows these formatting lines in the diff. A loader that resolves YAML timestamps would read such dates as `Date` objects: keep using the core schema.
- **Activities with an empty *What you need* or *Good for*:** the activity schema needs both keys but allows an empty list (13 of the 60 TASK-023 activities have `materials: []`). Sveltia treats an empty required list as missing, so such an entry saves as a draft but cannot be moved to *In review* or *Ready* in the CMS. Marking the fields `required: false` does not help: with `omit_empty_optional_fields` the CMS then drops the empty key on save, which the schema rejects. Until the activity schema treats a missing key as an empty list (`scripts/lib/activities-schema.mjs`, then `required: false` on both fields here), a maintainer reviews and merges these pull requests on GitHub.
- **Features that need a CDN** (emoji picker, code-block syntax highlighting, map tiles) are blocked by the CSP. The configuration does not use them.
- A token in `localStorage` is readable by any script running on `editor.curosee.com`: never add analytics, tag managers or other third-party scripts to the editor.
