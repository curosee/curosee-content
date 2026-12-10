# CuroSee editor

Sveltia CMS for human editors, built into a static site for `https://editor.curosee.com`. Every save is a pull request
in this repository.

- Setup, security model, editor guide and maintenance: [docs/cms-editor.md](../docs/cms-editor.md).
- CMS configuration: [public/config.yml](public/config.yml) (mirrors `scripts/lib/schema.mjs`; `npm run check` enforces it).
- Response headers (CSP): [public/_headers](public/_headers), [deploy/Caddyfile](deploy/Caddyfile),
  [deploy/nginx.conf](deploy/nginx.conf). Container: [Dockerfile](Dockerfile).

```bash
npm ci && npm test && npm run check && npm run build && npm run check:dist && npm run smoke
```
