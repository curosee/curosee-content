// YAML exactly as Sveltia CMS writes it (5.29.0, `output.yaml` left at its defaults), so that files
// written by our scripts and files saved in the editor look the same, and a save in the editor shows
// only what the person changed.
//
// Taken from Sveltia's bundled serializer: the `yaml` library (v2) with plain strings, single quotes
// where quoting is needed, no line wrapping, and quotes forced on strings a YAML 1.1 parser would read
// as a boolean or a number. Dates stay unquoted (`2024-02-22`): parse with the core schema, where
// they are strings (frontmatter.mjs). Check after a Sveltia upgrade: npm test (sveltia-yaml.test.mjs
// holds files saved by the editor) and npm run content:format -- --check.
import { Document, visit } from 'yaml';

const YAML11_BOOL = /^(?:y|Y|yes|Yes|YES|n|N|no|No|NO|true|True|TRUE|false|False|FALSE|on|On|ON|off|Off|OFF)$/;
const YAML11_NUMBER = new RegExp(
  String.raw`^[-+]?(?:0b[01_,]+|0[0-7_,]+|0x[\da-fA-F_,]+|(?:\d[\d_,]*)?\.[\d_,]*(?:[eE][-+]?\d+)?|\d[\d_,]*|\d[\d_]*(?::[0-5]?\d)+(?:\.[\d_]*)?)$`,
);
// Line breaks that YAML would otherwise fold away: written double-quoted with YAML escapes.
const SPECIAL = /[\u0085\u2028\u2029]/;
const ESCAPES = { '\u0085': '\\N', '\u2028': '\\L', '\u2029': '\\P' };
const specialString = {
  tag: 'tag:yaml.org,2002:str',
  default: true,
  identify: (/** @type {unknown} */ value) => typeof value === 'string' && SPECIAL.test(value),
  resolve: (/** @type {string} */ value) => value,
  stringify: (/** @type {{ value: string }} */ { value }) =>
    JSON.stringify(value).replace(new RegExp(SPECIAL.source, 'g'), (c) => ESCAPES[/** @type {keyof typeof ESCAPES} */ (c)]),
};

/**
 * @param {unknown} data
 * @returns {string} YAML without a trailing newline
 */
export function sveltiaYaml(data) {
  const doc = new Document(data, { customTags: (tags) => [specialString, ...tags] });
  visit(doc, {
    Scalar(_, node) {
      if (typeof node.value === 'string' && (YAML11_BOOL.test(node.value) || YAML11_NUMBER.test(node.value))) node.type = 'QUOTE_SINGLE';
    },
  });
  return doc
    .toString({ indent: 2, indentSeq: true, blockQuote: true, lineWidth: 0, defaultKeyType: 'PLAIN', defaultStringType: 'PLAIN', singleQuote: true })
    .trim();
}
