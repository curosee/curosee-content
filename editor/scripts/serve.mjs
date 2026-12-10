#!/usr/bin/env node
// Local preview of the built editor with the production headers: npm run build && npm run preview [-- --port 4173]
// Sign-in with GitHub needs the real host (the auth Worker only accepts editor.curosee.com). On localhost the sign-in
// page also offers "Work with Local Repository", which edits a clone on your disk (Chromium browsers), and
// "Sign In Using Access Token" with a fine-grained token (docs/cms-editor.md).
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { headersFor, parseHeadersFile, read } from './lib/headers.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.yml': 'application/yaml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

/**
 * Static server for dist/ that sends the headers from public/_headers (minus HSTS, as this is plain http).
 * @param {string} root built site folder
 */
export function createEditorServer(root) {
  const rules = parseHeadersFile(read(new URL('../public/_headers', import.meta.url)));
  return createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
    const file = path.join(root, pathname.endsWith('/') ? `${pathname}index.html` : pathname);
    const headers = headersFor(rules, pathname);
    delete headers['Strict-Transport-Security'];
    if (!file.startsWith(root + path.sep) || pathname === '/_headers' || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, headers).end('Not found');
      return;
    }
    res.writeHead(200, { ...headers, 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { port: { type: 'string', default: '4173' }, dir: { type: 'string' } } });
  const root = path.resolve(values.dir ?? fileURLToPath(new URL('../dist/', import.meta.url)));
  createEditorServer(root).listen(Number(values.port), '127.0.0.1', () => console.log(`http://localhost:${values.port}`));
}
