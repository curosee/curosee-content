// Compares a Sveltia CMS collection (its `fields`) with the JSON Schema generated from scripts/lib/schema.mjs.
// The goal is that the CMS cannot write a file that content:check rejects, and cannot hide a key that the schema allows.

/** Strings that exercise the patterns used in the schemas. Content values of the same field are added per check. */
export const PATTERN_PROBES = [
  '',
  ' ',
  'a',
  'A',
  'a b',
  ' a',
  'a ',
  'a\nb',
  'abc-def',
  'abc--def',
  '-abc',
  'abc-',
  'Abc',
  'é',
  'a_b',
  '<b>x</b>',
  '**x**',
  '[x](y)',
  'a#b',
  'a|b',
  'x`y',
  '{x}',
  'a\\b',
  'http://x.example',
  'https://x.example',
  'https://x.example/p?q=1#f',
  'https://u:p@x.example',
  'https://x.example/a b',
  'https://x.example\\y',
  'www.x.example',
  'see www.x.example',
  '/',
  '/a',
  '//a',
  '/\\a',
  '/a b',
  '/a/b-c',
  '/media/a.webp',
  '/media/a/b.png',
  '/media/A.webp',
  '/media/../a.webp',
  '/media/a.svg',
  '2024-01-01',
  '2024-1-1',
  'P1',
  'S3',
  'H9',
  'X1',
  'P10',
  'p1-01',
  's3-08',
  'p1-1',
  '0123456789abcdef',
  '0123456789ABCDEF',
  '0123456789abcde',
  'mailto:x@y.example',
];

/** JSON type that a CMS field writes. */
export function widgetType(field) {
  switch (field.widget ?? 'string') {
    case 'string':
    case 'text':
    case 'markdown':
    case 'richtext':
    case 'datetime':
    case 'color':
    case 'code':
    case 'uuid':
      return 'string';
    case 'select':
    case 'relation':
    case 'image':
    case 'file':
      return field.multiple ? 'array' : 'string';
    case 'boolean':
      return 'boolean';
    case 'number':
      return field.value_type === 'int' ? 'integer' : field.value_type === 'float' ? 'number' : 'string';
    case 'list':
      return 'array';
    case 'object':
      return 'object';
    default:
      return 'unknown';
  }
}

/** All `pattern` values of a JSON Schema string node (zod emits several regexes as allOf). */
export function schemaPatterns(node) {
  const out = [];
  if (typeof node.pattern === 'string') out.push(node.pattern);
  for (const part of node.allOf ?? []) if (typeof part.pattern === 'string') out.push(part.pattern);
  return out;
}

/** Regex string of a CMS `pattern` option (`[regex, message]` or a plain string). */
export function fieldPattern(field) {
  if (Array.isArray(field.pattern)) return field.pattern[0];
  return typeof field.pattern === 'string' ? field.pattern : undefined;
}

/**
 * Probes on which the CMS pattern and the schema patterns disagree.
 * @param {string[]} patterns schema patterns (all must match)
 * @param {string} cmsPattern
 * @param {string[]} extra additional probes (content values)
 */
export function patternDisagreements(patterns, cmsPattern, extra = []) {
  const schema = patterns.map((p) => new RegExp(p));
  const cms = new RegExp(cmsPattern);
  return [...new Set([...PATTERN_PROBES, ...extra])].filter((probe) => schema.every((re) => re.test(probe)) !== cms.test(probe));
}

const isRequired = (field) => field.required === undefined || field.required === true || (Array.isArray(field.required) && field.required.length > 0);

/**
 * @param {object} opts
 * @param {any} opts.schema JSON Schema of the whole file (type object)
 * @param {any[]} opts.fields CMS fields of the collection
 * @param {string} opts.collection
 * @param {boolean} opts.hasBody whether the format can have a Markdown body (frontmatter formats); a `body` field is then
 *   allowed besides the schema properties. Files with a body but no body field are reported by content-compare.mjs.
 * @param {Record<string, string[]>} [opts.samples] content values by field path, used as extra pattern probes
 * @param {(path: string, field: any) => string[] | undefined} [opts.optionSource] expected select options by field path
 * @returns {string[]} errors
 */
export function compareCollection({ schema, fields, collection, hasBody, samples = {}, optionSource }) {
  /** @type {string[]} */
  const errors = [];
  const err = (path, message) => errors.push(`${collection}: ${path}: ${message}`);

  const compareObject = (node, cmsFields, path, root) => {
    if (node.type !== 'object' || !node.properties) {
      err(path || '(root)', 'schema node is not an object with properties');
      return;
    }
    const required = new Set(node.required ?? []);
    const byName = new Map(cmsFields.map((f) => [f.name, f]));
    for (const [name, prop] of Object.entries(node.properties)) {
      const field = byName.get(name);
      const fieldPath = path ? `${path}.${name}` : name;
      if (!field) {
        err(fieldPath, 'in the schema but not in the CMS config (the editor cannot show it)');
        continue;
      }
      compareField(prop, field, fieldPath, required.has(name));
    }
    for (const field of cmsFields) {
      if (node.properties[field.name]) continue;
      if (root && hasBody && field.name === 'body' && ['richtext', 'markdown'].includes(field.widget)) continue;
      err(path ? `${path}.${field.name}` : field.name, 'in the CMS config but not in the schema (content:check would reject it)');
    }
  };

  const compareField = (prop, field, path, required) => {
    if (prop.anyOf || prop.oneOf || prop.not) {
      err(path, 'schema uses anyOf/oneOf/not, which this check does not support: compare by hand and extend the check');
      return;
    }
    if (isRequired(field) !== required) err(path, `required is ${isRequired(field)} in the CMS, ${required} in the schema`);
    const wtype = widgetType(field);
    if (prop.type !== wtype) {
      err(path, `type ${prop.type} in the schema, but widget ${field.widget ?? 'string'} writes ${wtype}`);
      return;
    }
    if (prop.type === 'string') compareString(prop, field, path);
    else if (prop.type === 'array') compareArray(prop, field, path);
    else if (prop.type === 'object') compareObject(prop, field.fields ?? [], path, false);
    else if (prop.type === 'integer' || prop.type === 'number') {
      const min = prop.exclusiveMinimum !== undefined ? prop.exclusiveMinimum + (prop.type === 'integer' ? 1 : 0) : prop.minimum;
      if (min !== undefined && field.min !== min) err(path, `minimum ${min} in the schema, min ${field.min} in the CMS`);
      if (prop.maximum !== undefined && prop.maximum < Number.MAX_SAFE_INTEGER && field.max !== prop.maximum)
        err(path, `maximum ${prop.maximum} in the schema, max ${field.max} in the CMS`);
    }
  };

  const compareOptions = (expected, field, path) => {
    const values = (field.options ?? []).map((o) => (typeof o === 'object' ? String(o.value) : String(o)));
    const missing = expected.filter((v) => !values.includes(v));
    const extra = values.filter((v) => !expected.includes(v));
    if (missing.length) err(path, `options missing in the CMS: ${missing.join(', ')}`);
    if (extra.length) err(path, `options not allowed by the schema: ${extra.join(', ')}`);
    return values;
  };

  const compareString = (prop, field, path) => {
    const widget = field.widget ?? 'string';
    const patterns = schemaPatterns(prop);
    if (prop.enum) {
      if (widget !== 'select') err(path, `schema has an enum, the CMS needs a select (has ${widget})`);
      else compareOptions(prop.enum.map(String), field, path);
      return;
    }
    if (widget === 'string' || widget === 'text') {
      if (prop.maxLength !== undefined && field.maxlength !== prop.maxLength)
        err(path, `maxLength ${prop.maxLength} in the schema, maxlength ${field.maxlength} in the CMS`);
      if (prop.maxLength === undefined && field.maxlength !== undefined) err(path, `maxlength ${field.maxlength} in the CMS, none in the schema`);
      const minLength = prop.minLength ?? 0;
      if (minLength > 1 && field.minlength !== minLength) err(path, `minLength ${minLength} in the schema, minlength ${field.minlength} in the CMS`);
      if (minLength <= 1 && field.minlength !== undefined) err(path, `minlength ${field.minlength} in the CMS, ${minLength} in the schema`);
      const cmsPattern = fieldPattern(field);
      if (patterns.length && !cmsPattern) err(path, `schema pattern ${patterns.join(' AND ')} has no CMS pattern`);
      else if (!patterns.length && cmsPattern) err(path, 'CMS pattern without a schema pattern');
      else if (cmsPattern) {
        const diff = patternDisagreements(patterns, cmsPattern, samples[path] ?? []);
        if (diff.length) err(path, `CMS pattern and schema disagree on ${diff.map((d) => JSON.stringify(d)).join(', ')}`);
      }
      return;
    }
    if (widget === 'select') {
      const expected = optionSource?.(path, field);
      const values = expected ? compareOptions(expected, field, path) : (field.options ?? []).map((o) => String(o?.value ?? o));
      for (const value of values) {
        if (!patterns.every((p) => new RegExp(p).test(value))) err(path, `option ${JSON.stringify(value)} does not match the schema pattern`);
      }
      return;
    }
    if (widget === 'datetime') {
      if (field.type !== 'date' || field.format !== 'YYYY-MM-DD') err(path, 'dates need type: date and format: YYYY-MM-DD');
      if (!patterns.includes('^\\d{4}-\\d{2}-\\d{2}$')) err(path, 'datetime widget but the schema is not a YYYY-MM-DD date');
      return;
    }
    if (widget === 'image' || widget === 'file') {
      if (patterns.length && !patterns.some((p) => p.includes('media'))) err(path, 'image widget, but the schema does not expect a /media path');
      return;
    }
    if (widget === 'relation' || widget === 'markdown' || widget === 'richtext') return;
    err(path, `widget ${widget} is not handled by this check`);
  };

  const compareArray = (prop, field, path) => {
    const widget = field.widget;
    if (prop.minItems !== undefined && field.min !== prop.minItems) err(path, `minItems ${prop.minItems} in the schema, min ${field.min} in the CMS`);
    if (prop.minItems === undefined && field.min !== undefined) err(path, `min ${field.min} in the CMS, no minItems in the schema`);
    if (prop.maxItems !== undefined && field.max !== prop.maxItems) err(path, `maxItems ${prop.maxItems} in the schema, max ${field.max} in the CMS`);
    if (prop.maxItems === undefined && field.max !== undefined) err(path, `max ${field.max} in the CMS, no maxItems in the schema`);
    const items = prop.items ?? {};
    if (widget === 'select') {
      const expected = items.enum ? items.enum.map(String) : optionSource?.(path, field);
      if (!expected) {
        err(path, 'multiple select, but the schema items have no enum and no option source is known');
        return;
      }
      const values = compareOptions(expected, field, path);
      for (const value of values) {
        if (!schemaPatterns(items).every((p) => new RegExp(p).test(value))) err(path, `option ${JSON.stringify(value)} does not match the schema pattern`);
      }
      return;
    }
    if (widget !== 'list') {
      err(path, `array in the schema, widget ${widget} in the CMS`);
      return;
    }
    if (field.types) {
      compareTypes(items, field, path);
      return;
    }
    if (field.fields) {
      compareObject(items, field.fields, `${path}[]`, false);
      return;
    }
    if (field.field) {
      compareField(items, { ...field.field, required: true }, `${path}[]`, true);
      return;
    }
    // A list without `field`/`fields` is a list of strings edited as comma-separated text.
    if (items.type !== 'string') err(path, `simple list in the CMS writes strings, schema items are ${items.type}`);
    const patterns = schemaPatterns(items);
    const cmsPattern = fieldPattern(field);
    if (patterns.length && !cmsPattern) err(path, 'schema items have a pattern, the CMS list has none');
    else if (cmsPattern) {
      const diff = patternDisagreements(patterns, cmsPattern, samples[`${path}[]`] ?? []);
      if (diff.length) err(path, `CMS pattern and schema disagree on ${diff.map((d) => JSON.stringify(d)).join(', ')}`);
    }
  };

  /**
   * A list with `types` (Sveltia variable types) against a schema union (zod discriminatedUnion → oneOf): each union
   * member is an object whose type key is a const, compared with the CMS type of that name (the CMS writes the type
   * key itself, so it is not a field).
   */
  const compareTypes = (items, field, path) => {
    const typeKey = field.typeKey ?? 'type';
    const variants = items.oneOf ?? items.anyOf;
    if (!Array.isArray(variants) || !variants.every((v) => v.type === 'object' && typeof v.properties?.[typeKey]?.const === 'string')) {
      err(path, 'CMS list with types, but the schema items are not a union of objects with a constant type key');
      return;
    }
    const byName = new Map(field.types.map((t) => [t.name, t]));
    for (const v of variants) {
      const name = v.properties[typeKey].const;
      const type = byName.get(name);
      if (!type) {
        err(`${path}[${name}]`, 'in the schema but not a type in the CMS');
        continue;
      }
      const { [typeKey]: _, ...properties } = v.properties;
      compareObject({ ...v, properties, required: (v.required ?? []).filter((r) => r !== typeKey) }, type.fields ?? [], `${path}[${name}]`, false);
    }
    const names = new Set(variants.map((v) => v.properties[typeKey].const));
    for (const t of field.types) if (!names.has(t.name)) err(`${path}[${t.name}]`, 'a CMS type the schema does not allow');
  };

  compareObject(schema, fields, '', true);
  return errors;
}
