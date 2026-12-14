// Checks the files in content/ against the CMS config: file layout, keys the CMS does not know, and values that the
// CMS shares between languages (i18n: duplicate / sync) but that differ between the language files.
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import yaml from 'js-yaml';

const FENCE_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Parses a content file like content:check does (YAML CORE schema, so dates stay strings).
 * @param {string} text @param {string} format CMS `format`
 */
export function parseEntry(text, format) {
  const source = text.replace(/^﻿/, '');
  if (format === 'yaml' || format === 'yml') return { data: yaml.load(source, { schema: yaml.CORE_SCHEMA }) ?? {}, body: '' };
  const match = FENCE_RE.exec(source);
  if (!match) return { data: {}, body: source };
  return { data: yaml.load(match[1], { schema: yaml.CORE_SCHEMA }) ?? {}, body: source.slice(match[0].length) };
}

/**
 * Keys in `data` that no CMS field defines, as dotted paths.
 * @param {any[]} fields @param {Record<string, unknown>} data @param {string} [prefix]
 */
export function unknownKeys(fields, data, prefix = '') {
  /** @type {string[]} */
  const out = [];
  const byName = new Map(fields.map((f) => [f.name, f]));
  for (const [key, value] of Object.entries(data ?? {})) {
    const field = byName.get(key);
    const p = prefix ? `${prefix}.${key}` : key;
    if (!field) {
      out.push(p);
      continue;
    }
    if (field.widget === 'object' && isPlainObject(value)) out.push(...unknownKeys(field.fields ?? [], value, p));
    if (field.widget === 'list' && field.fields && Array.isArray(value)) {
      value.forEach((item, i) => {
        if (isPlainObject(item)) out.push(...unknownKeys(field.fields, item, `${p}[${i}]`));
      });
    }
    // A list with types: each item is checked against the fields of its type; an unknown type is itself unknown.
    if (field.widget === 'list' && field.types && Array.isArray(value)) {
      const typeKey = field.typeKey ?? 'type';
      value.forEach((item, i) => {
        if (!isPlainObject(item)) return;
        const type = field.types.find((t) => t.name === item[typeKey]);
        if (!type) out.push(`${p}[${i}].${typeKey}`);
        else out.push(...unknownKeys([{ name: typeKey }, ...(type.fields ?? [])], item, `${p}[${i}]`));
      });
    }
  }
  return out;
}

/**
 * String values by field path (`a.b`, list items `a[]`), used as extra probes for the pattern comparison.
 * @param {Record<string, unknown>} data @param {Record<string, string[]>} acc @param {string} [prefix]
 */
export function collectSamples(data, acc, prefix = '') {
  for (const [key, value] of Object.entries(data ?? {})) {
    const p = prefix ? `${prefix}.${key}` : key;
    const add = (k, v) => {
      if (typeof v === 'string') (acc[k] ??= []).push(v);
    };
    if (Array.isArray(value)) {
      for (const item of value) {
        if (isPlainObject(item)) collectSamples(item, acc, `${p}[]`);
        else add(`${p}[]`, item);
      }
    } else if (isPlainObject(value)) collectSamples(value, acc, p);
    else add(p, value);
  }
  return acc;
}

/**
 * The part of an entry that the CMS keeps identical in every language.
 * @param {any[]} fields @param {any} data @param {'duplicate' | 'sync'} mode
 */
export function sharedProjection(fields, data, mode) {
  if (!isPlainObject(data)) return undefined;
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const field of fields) {
    const value = data[field.name];
    if (field.i18n === mode) {
      out[field.name] = value;
      continue;
    }
    if (field.i18n !== true) continue;
    if (field.widget === 'object' && field.fields) {
      const sub = sharedProjection(field.fields, value, mode);
      if (sub && Object.keys(sub).length) out[field.name] = sub;
    } else if (field.widget === 'list' && field.fields && Array.isArray(value)) {
      const items = value.map((item) => sharedProjection(field.fields, item, mode) ?? {});
      if (items.some((item) => Object.keys(item).length)) out[field.name] = items;
    }
  }
  return out;
}

/** Stable JSON (sorted keys, undefined dropped) for comparing values. */
export function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (isPlainObject(value)) {
    return `{${Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(value[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

/**
 * @param {object} opts
 * @param {string} opts.root repository root
 * @param {any} opts.collection CMS collection (folder collection with i18n multiple_files)
 * @param {string[]} opts.locales
 * @returns {Promise<{ errors: string[], warnings: string[], samples: Record<string, string[]>, entries: number }>}
 */
export async function checkCollectionContent({ root, collection, locales }) {
  const errors = [];
  const warnings = [];
  /** @type {Record<string, string[]>} */
  const samples = {};
  const dir = path.join(root, collection.folder);
  const ext = collection.extension ?? 'md';
  const pathTemplate = collection.path ?? '{{slug}}';
  if (pathTemplate !== '{{slug}}/index') errors.push(`${collection.name}: path must be '{{slug}}/index' (leaf bundles)`);
  if (!existsSync(dir)) {
    // Classroom kits arrive by pull request, and the first ones may not exist yet. Every other collection needs its folder.
    if (collection.name === 'classroom' && collection.create === false) {
      return { errors, warnings: [...warnings, `${collection.name}: folder ${collection.folder} does not exist yet (no kits)`], samples, entries: 0 };
    }
    return { errors: [...errors, `${collection.name}: folder ${collection.folder} does not exist`], warnings, samples, entries: 0 };
  }

  const fileRe = new RegExp(`^index\\.(${locales.join('|')})\\.${ext.replace('.', '\\.')}$`);
  let entries = 0;
  for (const dirent of await readdir(dir, { withFileTypes: true })) {
    if (dirent.name === '.gitkeep') continue;
    const rel = `${collection.folder}/${dirent.name}`;
    if (!dirent.isDirectory()) {
      errors.push(`${rel}: the CMS only reads folders <key>/index.<locale>.${ext}`);
      continue;
    }
    entries++;
    /** @type {Map<string, any>} */
    const byLocale = new Map();
    for (const file of await readdir(path.join(dir, dirent.name))) {
      const m = fileRe.exec(file);
      if (!m) {
        // Media sit in media/, not next to the entry; anything else here is invisible to the CMS.
        warnings.push(`${rel}/${file}: not an index.<locale>.${ext} file, the CMS ignores it`);
        continue;
      }
      const { data, body } = parseEntry(await readFile(path.join(dir, dirent.name, file), 'utf8'), collection.format);
      if (body.trim() && !collection.fields.some((f) => f.name === (collection.body_field ?? 'body'))) {
        errors.push(`${rel}/${file}: has a Markdown body, but the collection has no body field (a save would drop it)`);
      }
      if (!isPlainObject(data)) {
        errors.push(`${rel}/${file}: not a YAML mapping`);
        continue;
      }
      byLocale.set(m[1], data);
      for (const key of unknownKeys(collection.fields, data)) {
        errors.push(`${rel}/${file}: key "${key}" is not defined in the CMS config (editors cannot see it and a save may drop it)`);
      }
      collectSamples(data, samples);
    }
    for (const [mode, report] of /** @type {const} */ ([
      ['duplicate', errors],
      ['sync', warnings],
    ])) {
      const seen = new Map();
      for (const [locale, data] of byLocale) {
        const key = stable(sharedProjection(collection.fields, data, mode));
        if (!seen.has(key)) seen.set(key, []);
        seen.get(key).push(locale);
      }
      if (seen.size > 1) {
        const groups = [...seen.values()].map((l) => l.join('+')).join(' / ');
        report.push(`${rel}: fields with i18n: ${mode} differ between languages (${groups}); the CMS ${mode === 'duplicate' ? 'overwrites them with the default language on save' : 'copies the next change to every language'}`);
      }
    }
  }
  return { errors, warnings, samples, entries };
}
