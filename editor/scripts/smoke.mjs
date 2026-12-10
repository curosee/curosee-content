#!/usr/bin/env node
// End-to-end smoke test of the built editor in headless Chromium: npm run build && npm run smoke
//
// GitHub is replaced by a read-only mock of its REST and GraphQL API that serves the files of this clone (git HEAD), so
// no token, network or OAuth is involved. The test signs in with a fake token, opens the collections and an article,
// checks the right-to-left pane, edits one English title and saves. The mock records the commit the CMS would push and
// the test checks that it only changes that title: other files may be re-quoted, but their data and bodies must not
// change. Also fails on CSP violations, page errors and requests to origins outside the CSP allow list.
//
// Run it after every @sveltia/cms upgrade. Needs Playwright's Chromium: npx playwright install chromium
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { chromium } from 'playwright';
import { parseEntry, stable } from './lib/content-compare.mjs';
import { createEditorServer } from './serve.mjs';

// Optional booleans whose default is false: the CMS writes `false` when it saves an entry that
// left them out. Same meaning for the site, so compare them as absent.
const DEFAULT_FALSE = [['seo', 'noindex']];
function normalizeDefaults(data) {
  const copy = structuredClone(data);
  for (const [parent, key] of DEFAULT_FALSE) {
    if (copy[parent] && copy[parent][key] === false) delete copy[parent][key];
  }
  return copy;
}

const EDITOR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(process.env.CONTENT_ROOT ?? path.join(EDITOR, '..'));
const config = yaml.load(readFileSync(path.join(EDITOR, 'public/config.yml'), 'utf8'));
const OWNER_REPO = config.backend.repo;
const git = (...args) => execFileSync('git', ['-C', REPO, ...args], { maxBuffer: 1 << 28 });
const HEAD = git('rev-parse', 'HEAD').toString().trim();
const TREE = git('rev-parse', 'HEAD^{tree}').toString().trim();
const FILES = git('ls-tree', '-r', '-l', 'HEAD')
  .toString()
  .trim()
  .split('\n')
  .map((line) => {
    const [meta, file] = line.split('\t');
    const [mode, type, sha, size] = meta.trim().split(/\s+/);
    return { path: file, mode, type, sha, size: Number(size), url: `https://api.github.com/repos/${OWNER_REPO}/git/blobs/${sha}` };
  });
const blob = (sha) => git('cat-file', 'blob', sha);

const failures = [];
const fail = (message) => {
  failures.push(message);
  console.log(`FAIL ${message}`);
};
const ok = (message) => console.log(`ok   ${message}`);

/** @type {any[]} */
const writes = [];
const unhandled = [];

/** Answers the GraphQL queries Sveltia CMS sends for the GitHub backend (read paths plus the editorial-workflow save). */
function graphql({ query: q, variables }) {
  if (/mutation/.test(q)) {
    writes.push({ query: q, variables });
    if (/createRef\(/.test(q)) return { createRef: { ref: { name: variables?.input?.name ?? 'x' } } };
    if (/createCommitOnBranch\(/.test(q)) return { createCommitOnBranch: { commit: { oid: 'f'.repeat(40), committedDate: new Date().toISOString() } } };
    return {};
  }
  if (/fork: repository\(/.test(q)) return { fork: { id: 'R_1', ref: null, defaultBranchRef: { name: 'main' } }, base: { ref: { target: { oid: HEAD } } } };
  if (/refUpdateRule/.test(q)) return { repository: { ref: { refUpdateRule: null } } };
  if (/history\(first: 1\) \{/.test(q)) return { repository: { ref: { target: { history: { nodes: [{ oid: HEAD, message: 'head' }] } } } } };
  if (/pullRequests\(/.test(q)) return { repository: { pullRequests: { nodes: [] } } };
  const repository = {};
  const author = { author: { name: 'Smoke', email: 'smoke@example.com', user: { id: 1, login: 'smoke' } }, committedDate: '2026-01-01T00:00:00Z' };
  for (const [, alias] of q.matchAll(/(commit_\d+):\s*ref\(/g)) repository[alias] = { target: { history: { nodes: [author] } } };
  for (const [, alias, sha] of q.matchAll(/(\w+):\s*object\(oid:\s*"([0-9a-f]{40})"\)\s*\{\s*\.\.\. on Blob/g)) {
    repository[alias] = { text: blob(sha).toString('utf8'), isTruncated: false };
  }
  for (const [, alias] of q.matchAll(/(commit_\d+):\s*object\(/g)) repository[alias] = { status: null, deployments: { nodes: [] }, checkSuites: { nodes: [] } };
  if (Object.keys(repository).length) return { repository };
  unhandled.push(q.replace(/\s+/g, ' ').slice(0, 200));
  return undefined;
}

async function github(route) {
  const req = route.request();
  const { pathname } = new URL(req.url());
  const json = (body, status = 200) => route.fulfill({ status, json: body });
  const repoPath = `/repos/${OWNER_REPO}`;
  if (pathname === '/user') return json({ login: 'smoke', name: 'Smoke Test', id: 1, avatar_url: 'https://avatars.githubusercontent.com/u/1' });
  if (pathname === repoPath) {
    return json({ name: OWNER_REPO.split('/')[1], full_name: OWNER_REPO, private: false, default_branch: 'main', permissions: { admin: false, push: true, pull: true } });
  }
  if (pathname.startsWith(`${repoPath}/git/trees/`)) return json({ sha: TREE, truncated: false, tree: FILES });
  const blobMatch = new RegExp(`^${repoPath}/git/blobs/([0-9a-f]{40})$`).exec(pathname);
  if (blobMatch) return json({ sha: blobMatch[1], encoding: 'base64', content: blob(blobMatch[1]).toString('base64') });
  if (pathname === '/graphql') {
    const data = graphql(JSON.parse(req.postData() ?? '{}'));
    return data === undefined ? json({ errors: [{ message: 'not handled by the smoke-test mock' }] }) : json({ data });
  }
  if (req.method() === 'POST' && pathname.endsWith('/pulls')) {
    writes.push({ path: pathname, body: req.postData() });
    return json({ number: 1, node_id: 'PR_1', html_url: `https://github.com/${OWNER_REPO}/pull/1`, head: { ref: 'x', sha: 'f'.repeat(40) }, labels: [] }, 201);
  }
  if (req.method() === 'POST' && pathname.endsWith('/labels')) return json([]);
  unhandled.push(`${req.method()} ${pathname}`);
  return json({ message: 'Not Found' }, 404);
}

const server = createEditorServer(path.join(EDITOR, 'dist'));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`;
const browser = await chromium.launch({ args: ['--use-gl=disabled', '--disable-gpu-compositing'] });
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const problems = [];
  const origins = new Set();
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => {
    if (m.text().startsWith('CSP-VIOLATION')) problems.push(m.text());
  });
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (/^https?:$/.test(u.protocol) && u.origin !== base) origins.add(u.origin);
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP-VIOLATION ${e.violatedDirective} ${e.blockedURI}`));
  });
  await page.route('https://www.githubstatus.com/**', (r) => r.fulfill({ json: { status: { indicator: 'none' } } }));
  await page.route('https://avatars.githubusercontent.com/**', (r) => r.fulfill({ status: 204, body: '' }));
  await page.route('https://api.github.com/**', github);

  // Sign-in page: the config parsed (Sveltia shows config errors instead of the sign-in buttons).
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Sign In with/ }).waitFor();
  ok('config loads, sign-in page shown');
  await page.getByRole('button', { name: /Access Token/ }).click();
  await page.locator('input').first().fill(`github_pat_${'x'.repeat(40)}`);
  await page.getByRole('button', { name: /^Sign In$/ }).click();

  // Collections and entry counts.
  await page.getByText(config.collections[0].label, { exact: true }).first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(2000);
  const navText = await page.evaluate(() => document.body.innerText);
  for (const collection of config.collections) {
    const folders = new Set(FILES.filter((f) => f.path.startsWith(`${collection.folder}/`) && f.path.split('/').length === collection.folder.split('/').length + 2 && /\/index\.[a-z]{2}\./.test(f.path)).map((f) => f.path.split('/').at(-2)));
    if (!navText.includes(collection.label)) fail(`collection ${collection.label} missing from the sidebar`);
    else ok(`collection ${collection.name}: ${folders.size} entries in the repo`);
  }

  // An article that exists in English and Arabic.
  const articles = config.collections.find((c) => c.name === 'articles');
  const has = (key, locale) => FILES.some((f) => f.path === `${articles.folder}/${key}/index.${locale}.md`);
  const key = [...new Set(FILES.filter((f) => f.path.startsWith(`${articles.folder}/`)).map((f) => f.path.split('/')[2]))].sort().find((k) => has(k, 'en') && has(k, 'ar'));
  await page.evaluate((hash) => (location.hash = hash), `#/collections/articles/entries/${key}/index`);
  const title = page.getByRole('textbox').first();
  await title.waitFor();
  const original = parseEntry(blob(FILES.find((f) => f.path === `${articles.folder}/${key}/index.en.md`).sha).toString(), 'yaml-frontmatter');
  if ((await title.inputValue()) !== original.data.title) fail(`article ${key}: English title not loaded`);
  else ok(`article ${key} opens with its English title`);

  // Right-to-left: switch the second pane to Arabic; the title box must render right to left.
  await page.getByRole('combobox').nth(1).click();
  await page.getByRole('option', { name: /Arabic/ }).click();
  await page.waitForTimeout(1000);
  const arabicTitle = parseEntry(blob(FILES.find((f) => f.path === `${articles.folder}/${key}/index.ar.md`).sha).toString(), 'yaml-frontmatter').data.title;
  const direction = await page.evaluate((value) => {
    const input = [...document.querySelectorAll('input')].find((i) => i.value === value);
    return input ? getComputedStyle(input).direction : 'not found';
  }, arabicTitle);
  if (direction !== 'rtl') fail(`Arabic title box direction is ${direction}`);
  else ok('Arabic pane renders right to left');

  // Edit the English title and save: the CMS opens a branch and a pull request (editorial workflow).
  await title.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' (smoke)');
  await page.getByRole('button', { name: /^Save/ }).first().click();
  for (let i = 0; i < 40 && !writes.some((w) => w.path?.endsWith('/pulls')); i++) await page.waitForTimeout(250);
  const commit = writes.find((w) => /createCommitOnBranch/.test(w.query ?? ''));
  if (!commit) fail('no commit recorded after Save');
  else {
    const input = commit.variables.input;
    const expectedBranch = `cms/articles/${key}`;
    if (input.branch.branchName !== expectedBranch) fail(`branch ${input.branch.branchName}, expected ${expectedBranch}`);
    else ok(`saved to branch ${expectedBranch}`);
    if (!writes.some((w) => w.path?.endsWith('/pulls'))) fail('no pull request opened');
    else ok('pull request opened');
    if (input.fileChanges.deletions?.length) fail(`unexpected deletions: ${JSON.stringify(input.fileChanges.deletions)}`);
    for (const addition of input.fileChanges.additions) {
      const before = FILES.find((f) => f.path === addition.path);
      if (!before) {
        fail(`unexpected new file ${addition.path}`);
        continue;
      }
      const after = parseEntry(Buffer.from(addition.contents, 'base64').toString('utf8'), 'yaml-frontmatter');
      const old = parseEntry(blob(before.sha).toString(), 'yaml-frontmatter');
      const expected = addition.path.endsWith('/index.en.md') ? { ...old.data, title: `${old.data.title} (smoke)` } : old.data;
      if (stable(normalizeDefaults(after.data)) !== stable(normalizeDefaults(expected))) fail(`${addition.path}: frontmatter changed beyond the edit:\n  before ${stable(expected)}\n  after  ${stable(after.data)}`);
      else if (after.body.trim() !== old.body.trim()) fail(`${addition.path}: body changed`);
      else ok(`${addition.path}: only the intended change`);
    }
  }

  const allowed = new Set([base, 'https://api.github.com', 'https://www.githubstatus.com', 'https://avatars.githubusercontent.com', new URL(config.backend.base_url).origin]);
  for (const origin of origins) if (!allowed.has(origin)) fail(`request to ${origin}`);
  for (const problem of problems) fail(problem);
  if (unhandled.length) console.log(`note: mock did not handle ${unhandled.length} request(s): ${unhandled.slice(0, 3).join(' | ')}`);
} catch (error) {
  fail(`smoke test crashed: ${error.message.split('\n')[0]}`);
  const page = browser.contexts()[0]?.pages()[0];
  if (page) console.log(`page text: ${(await page.evaluate(() => document.body.innerText)).slice(0, 600)}`);
  if (unhandled.length) console.log(`unhandled: ${unhandled.join(' | ')}`);
} finally {
  await browser.close();
  server.close();
}
console.log(failures.length ? `\n${failures.length} failure(s)` : '\nsmoke test passed');
process.exit(failures.length ? 1 : 0);
