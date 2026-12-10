import { createHash } from 'node:crypto';
import { defineConfig } from 'vite';

/**
 * Subresource Integrity for the files index.html loads directly. Lazy chunks come from the same origin, and the npm
 * packages they are built from are verified by the sha512 hashes in package-lock.json (`npm ci`).
 * @returns {import('vite').Plugin}
 */
function sri() {
  return {
    name: 'curosee-sri',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const html = bundle['index.html'];
        if (!html || html.type !== 'asset') throw new Error('sri: index.html not found in the bundle');
        html.source = String(html.source).replace(/<(script|link)\b([^>]*?)\b(src|href)="\/([^"]+)"([^>]*)>/g, (tag, name, before, attr, file, after) => {
          const isCode = name === 'script' || /rel="(?:stylesheet|modulepreload)"/.test(before + after);
          if (!isCode) return tag;
          const item = bundle[file];
          if (!item) throw new Error(`sri: ${file} is not in the bundle`);
          const hash = createHash('sha384').update(item.type === 'chunk' ? item.code : item.source).digest('base64');
          return `<${name}${before}${attr}="/${file}" integrity="sha384-${hash}"${after}>`;
        });
      },
    },
  };
}

export default defineConfig({
  base: '/',
  plugins: [sri()],
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    // No inline assets or scripts: the CSP only allows files from this origin.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 4000,
  },
});
