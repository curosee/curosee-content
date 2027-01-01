// Renewal of a review record's "Language <locale>" row after a person edits that translation in the
// editor (owner's decision, 2027-01-02): the person who saved the text is its language reviewer.
// Only Language rows: rows about the source text (Sources, Quality and safety, Second safety,
// Advisor) are never renewed here, so an edit to the source language still fails content:check
// until those checks are done again.

const LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const FINGERPRINT_RE = /^[0-9a-f]{16}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const EDITS_HEADING = '## Editor edits';

/**
 * @param {string} record text of docs/editorial/reviews/<key>.md
 * @param {{ locale: string, previous: string, fingerprint: string, by: string, date: string, pr?: number }} change
 *   `previous`: fingerprint of the text before the push. The row is renewed only if it was for that text
 *   (so the text the person started from had been reviewed) and the push changed it.
 * @returns {{ record: string, renewed: boolean, reason: string }}
 */
export function renewLanguageRow(record, { locale, previous, fingerprint, by, date, pr }) {
  if (!LOGIN_RE.test(by)) throw new Error(`not a GitHub login: ${JSON.stringify(by)}`);
  if (!FINGERPRINT_RE.test(fingerprint)) throw new Error(`not a fingerprint: ${fingerprint}`);
  if (!FINGERPRINT_RE.test(previous)) throw new Error(`not a fingerprint: ${previous}`);
  if (!DATE_RE.test(date)) throw new Error(`not a date: ${date}`);
  const check = `language ${locale}`.toLowerCase();
  const lines = record.split('\n');
  let inside = false;
  let fence = false;
  let index = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^(```|~~~)/.test(line)) fence = !fence;
    if (fence) continue;
    const heading = /^##?\s+(.*?)\s*$/.exec(line);
    if (heading) inside = heading[1].toLowerCase() === 'verdicts';
    if (!inside || !line.trim().startsWith('|')) continue;
    const cells = line.trim().split('|').slice(1, -1).map((c) => c.replace(/`/g, '').trim());
    if (cells[0]?.toLowerCase() !== check) continue;
    if (index >= 0) return { record, renewed: false, reason: `more than one "Language ${locale}" row` };
    index = i;
  }
  if (index < 0) return { record, renewed: false, reason: `no "Language ${locale}" row` };
  const [name, verdict, text] = lines[index].trim().split('|').slice(1, -1).map((c) => c.replace(/`/g, '').trim());
  if (verdict.toLowerCase() !== 'pass') return { record, renewed: false, reason: `"Language ${locale}" is "${verdict}", not "pass"` };
  if (text === fingerprint) return { record, renewed: false, reason: 'already current' };
  if (previous === fingerprint) return { record, renewed: false, reason: 'this push did not change the text' };
  if (text !== previous) return { record, renewed: false, reason: `"Language ${locale}" was not for the text before this push: it needs a real review` };
  lines[index] = `| ${name} | pass | ${fingerprint} | ${by} | ${date} |`;
  let next = lines.join('\n').replace(/\s+$/, '');
  const note = `- ${date}, ${name}: text changed in the editor by ${by}${pr ? ` (#${pr})` : ''}, \`${text || 'none'}\` → \`${fingerprint}\`. Renewed automatically from that save; nobody else checked the new text.`;
  next = next.includes(`\n${EDITS_HEADING}\n`) ? `${next}\n${note}\n` : `${next}\n\n${EDITS_HEADING}\n\n${note}\n`;
  return { record: next, renewed: true, reason: 'renewed' };
}
