# Publishing: deploy the app after a content merge

The website (private repo `curosee/curosee.com`) downloads this repository when it is **built**
(`npm run content:sync`: validate, compile Markdown, copy `media/`). Merging to `main` here does
not change the live site until the app is rebuilt.

`.github/workflows/trigger-app-deploy.yml` closes that gap. On every push to `main` that touches
`content/**` or `media/**` it runs two jobs:

1. **Validate content** runs `npm run content:check` again (`main` has no branch protection on the
   free plan). This job checks out the repo and runs `npm ci`, so it gets **no secrets**.
2. **Request app deploy** runs only after validation passed. It holds the token and runs a single
   `curl`, with no checkout, no npm and no repo scripts, that starts the app's workflow:

   ```bash
   curl -X POST -H "Authorization: Bearer $APP_DEPLOY_TOKEN" \
     https://api.github.com/repos/curosee/curosee.com/actions/workflows/deploy-prod.yml/dispatches \
     -d '{"ref":"main","inputs":{"ref":"main","rebuild":"true"}}'
   ```

   GitHub answers `204 No Content` on success.

That starts **Deploy to Production (app/content only)** in the app repo
(`.github/workflows/deploy-prod.yml`, from its `main`): it rebuilds production from the tip of the app's `main`
(which must have a green Quality run), applies no migrations, refuses to run while migrations
are pending, and smoke-tests the new build. The app build validates the content once more and
fails on invalid published content, so a bad merge cannot reach the site.

## The editor (editor.curosee.com)

The editor is deployed the same way, by the app repo's **Deploy Editor** workflow
(`.github/workflows/deploy-editor.yml` there). The **Editor** workflow here
(`.github/workflows/editor.yml`) requests it after its checks pass on a push to `main` that
changed `editor/`, with the same token and the same rules: the checks run in a job without
secrets, a second job without checkout asks the GitHub API which files changed, and the job that
holds the token runs a single `curl`:

```bash
curl -X POST -H "Authorization: Bearer $APP_DEPLOY_TOKEN" \
  https://api.github.com/repos/curosee/curosee.com/actions/workflows/deploy-editor.yml/dispatches \
  -d '{"ref":"main","inputs":{"content_ref":"main"}}'
```

**Deploy Editor** only deploys commits of this repo's `main`, and a run started by the trigger bot
only the tip of `main`. Content-only pushes do not redeploy the editor: it reads content from
GitHub. Owner setup: [cms-editor.md](cms-editor.md) §3.5.

## Setup (owner, once)

The workflow does nothing until this secret exists; it stays green and prints a notice.

1. Create a **fine-grained personal access token** (or a GitHub App installation token)
   - Resource owner: `curosee`
   - Repository access: **only** `curosee/curosee.com`
   - Repository permissions: **Actions: Read and write** (Metadata: read-only is added
     automatically), everything else: **no access**. Never Contents: write, see below.
   - Expiry: the shortest you are willing to rotate (for example 90 days)
2. In **this** repo: Settings → Secrets and variables → Actions → New repository secret
   `APP_DEPLOY_TOKEN` = the token.
3. Test: Actions → **Trigger app deploy** → Run workflow (on `main`), then check the
   **Deploy to Production (app/content only)** run in `curosee/curosee.com`. For the editor:
   Actions → **Editor** → Run workflow on `main` with *deploy* ticked, then check the
   **Deploy Editor** run there.

Notes:

- **Why Actions only.** This repo is public and its `main` is unprotected: anyone who can push
  here (editors, AI agents) can add a workflow that reads this secret. With Contents: write on the
  app repo that token could push code to the app's unprotected `main`, which the `curosee-prod`
  self-hosted runner then runs with production secrets. An Actions-only token can only start a
  workflow that is already on the app's `main` (here: redeploy the tested `main`); it cannot
  push code or read secrets. This is the app's rule for every cross-repo trigger
  (`docs/RUNNER_SETUP.md` §7 there).
- Keep the token as a secret here only, never in content or workflow files, and rotate it on
  expiry or if a maintainer with secret access leaves.
- Keep the token in the **Request app deploy** job, and keep that job to the `curl`. A step that
  runs repo code or installs packages next to the token could read it (for example through
  `GITHUB_ENV` or `GITHUB_PATH`).
- Workflows from pull requests (including forks) do not receive the secret; only pushes to
  `main` and manual runs on `main` dispatch.
- Pushes in quick succession: `concurrency` keeps one request queued; the app side also
  serializes production deploys.
- `deploy-prod.yml` must exist on the app's `main`. Until the app's first release to `main`, the
  request fails with HTTP 404; deploy by hand then.
- Without the secret, publish by running **Deploy to Production (app/content only)** in the app
  repo by hand (Actions → Run workflow, ref `main`, "Force a fresh build" ticked).
- A build pinned to a content version uses `CONTENT_REF=<tag or SHA>` in the app's build
  environment; the default is `main`.
