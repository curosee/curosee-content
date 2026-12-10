// Media download (polite, sequential, cached) and WebP conversion for the WordPress migration.
import { createHash } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { MEDIA_MAX_BYTES, MEDIA_MAX_DIMENSION, MEDIA_WARN_BYTES } from '../lib/config.mjs';

const USER_AGENT = 'curosee-content-migration/1.0 (one-off media migration)';
const DELAY_MS = 400;

/** WordPress resized/scaled variants → original upload URL. */
export function wpOriginalUrl(url) {
  const u = new URL(url);
  if (!/(^|\.)curosee\.com$/.test(u.hostname) || !u.pathname.includes('/wp-content/uploads/')) return url;
  u.search = '';
  u.pathname = u.pathname.replace(/-\d+x\d+(?=\.[a-z0-9]+$)/i, '').replace(/-scaled(?=\.[a-z0-9]+$)/i, '');
  return u.toString();
}

/** File stem without WP size suffixes, sanitised to ASCII kebab-case. */
export function mediaStem(url) {
  const base = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? 'image')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/-\d+x\d+$/i, '')
    .replace(/-scaled$/i, '');
  const stem = base
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
  return stem || 'image';
}

/** "annie-spratt-4-4WPFLVhAY-unsplash.jpg" → "Annie Spratt / Unsplash" */
export function unsplashCredit(url) {
  const base = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '');
  const m = /^(.+)-([A-Za-z0-9_-]{11})-unsplash/.exec(base);
  if (!m) return undefined;
  const name = m[1]
    .split('-')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
  return `${name} / Unsplash`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Download a URL into the cache directory (once). Returns the cached file path or null.
 * @param {string} url
 * @param {string} cacheDir
 */
export async function download(url, cacheDir) {
  await mkdir(cacheDir, { recursive: true });
  const file = path.join(cacheDir, createHash('sha1').update(url).digest('hex'));
  try {
    await stat(file);
    return file;
  } catch {
    /* not cached */
  }
  await sleep(DELAY_MS);
  try {
    const res = await fetch(url, { headers: { 'user-agent': USER_AGENT }, redirect: 'follow', signal: AbortSignal.timeout(60_000) });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (!type.startsWith('image/')) return null;
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
    return file;
  } catch {
    return null;
  }
}

/**
 * Convert to WebP within the size budget. Returns output metadata.
 * @param {string} input
 * @param {string} output
 */
export async function toWebp(input, output) {
  const buf = await readFile(input);
  const attempts = [
    { width: MEDIA_MAX_DIMENSION, quality: 80 },
    { width: MEDIA_MAX_DIMENSION, quality: 72 },
    { width: 1600, quality: 72 },
    { width: 1200, quality: 65 },
  ];
  let out = null;
  let meta = null;
  for (const a of attempts) {
    const pipeline = sharp(buf, { failOn: 'none' })
      .rotate()
      .resize({ width: a.width, height: a.width, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: a.quality, effort: 5 });
    const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });
    out = data;
    meta = { width: info.width, height: info.height, quality: a.quality };
    // Aim for the warning budget (400 KB) but never go below 1600 px unless still over the hard limit.
    if (data.length <= MEDIA_WARN_BYTES || (a.width <= 1600 && data.length <= MEDIA_MAX_BYTES * 0.9)) break;
  }
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, /** @type {Buffer} */ (out));
  return { ...meta, bytes: out?.length ?? 0, originalBytes: buf.length };
}
