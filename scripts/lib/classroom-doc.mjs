// The field tables of docs/classroom/format.md, generated from the classroom schemas so that the page cannot drift from
// them. `npm run classroom:doc` writes them; a test in classroom.test.mjs fails when the page is out of date.
import { z } from 'zod';
import { classroomGuidelineSchema, classroomKitSchema } from './classroom.mjs';
import { DATE_RE, HTTPS_URL_RE, KEY_RE } from './config.mjs';

const MARK = (name) => [`<!-- classroom:doc ${name} -->`, `<!-- /classroom:doc ${name} -->`];

/** A short type and limit for one JSON Schema node. */
function typeOf(n) {
  if (n.const !== undefined) return `\`${n.const}\``;
  if (n.enum) return n.enum.every((v) => String(v).startsWith('glyph-')) ? 'a glyph key' : n.enum.map((v) => `\`${v}\``).join(', ');
  if (n.type === 'string') {
    if (n.pattern === KEY_RE.source) return n.maxLength ? `key, ≤ ${n.maxLength}` : 'key';
    if (n.pattern === DATE_RE.source) return 'date YYYY-MM-DD';
    if (n.pattern === HTTPS_URL_RE.source) return 'https URL';
    if (n.pattern === '^[0-9a-f]{16}$') return '16 hex digits';
    const size = n.minLength > 1 ? `${n.minLength} to ${n.maxLength}` : `≤ ${n.maxLength}`;
    return n.allOf ? `text ${size}` : `string ${size}`;
  }
  if (n.type === 'integer' || n.type === 'number') return `whole number ${n.minimum} to ${n.maximum}`;
  if (n.type === 'boolean') return 'true or false';
  if (n.type === 'array') {
    const items = n.items ?? {};
    const of = items.type === 'object' || items.oneOf ? (items.oneOf ? 'blocks (below)' : 'objects (below)') : typeOf(items);
    return `list ${n.minItems ?? 0} to ${n.maxItems} of ${of}`;
  }
  if (n.type === 'object') return 'object';
  return '?';
}

const cell = (s) => String(s ?? '').replace(/\|/g, '\\|');

/** Rows [path, required, type, notes] for a node and everything under it. */
function rows(n, at, required, out, variant = '') {
  if (at) out.push([at, required, typeOf(n), n.description ?? '', variant]);
  if (n.type === 'array' && n.items) {
    const items = n.items;
    if (items.oneOf) {
      for (const option of items.oneOf) rows({ ...option, description: undefined }, `${at}[]`, true, out, option.properties?.type?.const ?? '');
      // The block rows say their own type: drop the bare "path[]" rows of each option.
      for (let i = out.length - 1; i >= 0; i--) if (out[i][0] === `${at}[]` && out[i][4]) out.splice(i, 1);
    } else if (items.type === 'object') rows({ ...items, description: undefined }, `${at}[]`, true, out, variant);
    return out;
  }
  if (n.type !== 'object' || !n.properties) return out;
  // Sibling fields with the same schema and the same required flag share one row: pupil.{a,b}, statement.{en,es,…}.
  const groups = new Map();
  for (const [k, v] of Object.entries(n.properties)) {
    const sig = `${(n.required ?? []).includes(k)}|${JSON.stringify(v)}`;
    if (!groups.has(sig)) groups.set(sig, []);
    groups.get(sig).push([k, v]);
  }
  for (const group of groups.values()) {
    const names = group.map(([k]) => k);
    const name = names.length > 1 ? `{${names.join(',')}}` : names[0];
    rows(group[0][1], at ? `${at}.${name}` : name, (n.required ?? []).includes(names[0]), out, variant);
  }
  return out;
}

/** One Markdown table for a zod schema; fields of a pupil block carry the block type after the path. */
function table(schema) {
  const json = z.toJSONSchema(schema);
  const lines = ['| Field | Required | Type and limit | Notes |', '| --- | --- | --- | --- |'];
  for (const [at, required, type, notes, variant] of rows(json, '', true, [])) {
    if ((variant && /\.type$/.test(at)) || (type === 'object' && at.endsWith('[]'))) continue;
    lines.push(`| \`${cell(at)}\`${variant ? ` (${variant})` : ''} | ${required ? 'yes' : 'no'} | ${cell(type)} | ${cell(notes)} |`);
  }
  return lines.join('\n');
}

/** The generated tables: kit fields and classroom.yml fields. */
export function formatDocTables() {
  return { kit: table(classroomKitSchema), guideline: table(classroomGuidelineSchema) };
}

/** The page with each generated block replaced by the current table. */
export function replaceGenerated(doc, tables) {
  let out = doc;
  for (const [name, text] of Object.entries(tables)) {
    const [open, close] = MARK(name);
    const start = out.indexOf(open);
    const end = out.indexOf(close);
    if (start < 0 || end < start) throw new Error(`docs/classroom/format.md has no "${open}" … "${close}" block`);
    out = `${out.slice(0, start + open.length)}\n\n${text}\n\n${out.slice(end)}`;
  }
  return out;
}
