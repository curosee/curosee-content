// Frontmatter parsing/serialisation.
//
// YAML is parsed with the CORE schema: dates stay strings ("2024-02-29"), so the same file
// parses identically in Node, the app loader and Sveltia CMS. The app loader must do the same
// (gray-matter: engines.yaml = s => yaml.load(s, { schema: yaml.CORE_SCHEMA })).
import yaml from 'js-yaml';
import { sveltiaYaml } from './sveltia-yaml.mjs';

const FENCE_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

/**
 * @param {string} source
 * @returns {{ data: Record<string, unknown>, body: string, hasFrontmatter: boolean }}
 */
export function parseFrontmatter(source) {
  const text = source.replace(/^﻿/, '');
  const match = FENCE_RE.exec(text);
  if (!match) return { data: {}, body: text, hasFrontmatter: false };
  const loaded = yaml.load(match[1], { schema: yaml.CORE_SCHEMA });
  const data = loaded && typeof loaded === 'object' && !Array.isArray(loaded) ? loaded : {};
  return { data: /** @type {Record<string, unknown>} */ (data), body: text.slice(match[0].length), hasFrontmatter: true };
}

/**
 * @param {Record<string, unknown>} data
 * @param {string} body
 */
export function stringifyFrontmatter(data, body) {
  // Sveltia CMS's own output (sveltia-yaml.mjs), so a later save in the editor changes no formatting.
  const cleanBody = body.replace(/^\n+/, '').replace(/\s+$/, '');
  return `---\n${sveltiaYaml(dropUndefined(data))}\n---\n\n${cleanBody}\n`;
}

/**
 * A pure YAML content file (pocket aids, classroom kits) as Sveltia CMS writes it.
 * @param {unknown} data
 */
export function stringifyYamlFile(data) {
  return `${sveltiaYaml(dropUndefined(data))}\n`;
}

/** @param {unknown} value */
function dropUndefined(value) {
  if (Array.isArray(value)) return value.map(dropUndefined);
  if (value && typeof value === 'object') {
    /** @type {Record<string, unknown>} */
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue;
      out[k] = dropUndefined(v);
    }
    return out;
  }
  return value;
}
