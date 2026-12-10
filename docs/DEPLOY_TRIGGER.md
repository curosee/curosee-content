# Publishing: deploy the app after a content merge

The website (private repo `curosee/curosee.com`) downloads this repository when it is **built**
(`npm run content:sync`: validate, compile Markdown, copy `media/`). Merging to `main` here does
not change the live site until the app is rebuilt.

`.github/workflows/trigger-app-deploy.yml` closes that gap. On every push to `main` that touches
`content/**` or `media/**` it:

1. runs `npm run content:check` again (`main` has no branch protection on the free plan);
2. sends `repository_dispatch` with `event_type: content-published` to `curosee/curosee.com`.

In the app repo that event starts **Deploy to Production (app/content only)**
(`.github/workflows/deploy-prod.yml`): it rebuilds production from the tip of the app's `main`
(which must have a green Quality run), applies no migrations, refuses to run while migrations
are pending, and smoke-tests the new build. The app build validates the content once more and
fails on invalid published content, so a bad merge cannot reach the site.

## Setup (owner, once)

The workflow does nothing until this secret exists; it stays green and prints a notice.

1. Create a **fine-grained personal access token** (or a GitHub App installation token)
   - Resource owner: `curosee`
   - Repository access: **only** `curosee/curosee.com`
   - Repository permissions: **Contents: Read and write** (needed for `repository_dispatch`),
     everything else: no access
   - Expiry: the shortest you are willing to rotate (for example 90 days)
2. In **this** repo: Settings → Secrets and variables → Actions → New repository secret
   `APP_DEPLOY_TOKEN` = the token.
3. Test: Actions → **Trigger app deploy** → Run workflow (on `main`), then check the
   **Deploy to Production (app/content only)** run in `curosee/curosee.com`.

Notes:

- The token can write to the app repo. Keep it as a secret here only, never in content or
  workflow files, and rotate it on expiry or if a maintainer with secret access leaves.
- Workflows from pull requests (including forks) do not receive the secret; only pushes to
  `main` and manual runs on `main` dispatch.
- Pushes in quick succession: `concurrency` keeps one request queued; the app side also
  serializes production deploys.
- Without the secret, publish by running **Deploy to Production (app/content only)** in the app
  repo by hand (Actions → Run workflow, ref `main`, "Force a fresh build" ticked).
- A build pinned to a content version uses `CONTENT_REF=<tag or SHA>` in the app's build
  environment; the default is `main`.
