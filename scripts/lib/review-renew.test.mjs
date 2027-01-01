import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renewLanguageRow, EDITS_HEADING } from './review-renew.mjs';

const record = `# slug

## Language fa (round 1)

| Language fa | fail | 0000000000000000 | not | this table |

## Verdicts

| Check       | Verdict | Text             | By             | Date       |
| ----------- | ------- | ---------------- | -------------- | ---------- |
| Translator fa | written |                | translator-fa-5 | 2026-12-11 |
| Language fa | pass    | bb4b248ac3c6ff74 | language-fa-fB | 2026-12-12 |
| Language fr | fail    | c094eb6f9fe8c00c | language-fr-5  | 2026-12-11 |
| Advisor     | pass    | fae6356763164372 | advisor        | 2026-12-11 |
`;
const change = { locale: 'fa', previous: 'bb4b248ac3c6ff74', fingerprint: '0123456789abcdef', by: 'persian-reviewer', date: '2027-01-02', pr: 110 };

test('renews only the Language row of that locale, in the Verdicts table, and logs it', () => {
  const out = renewLanguageRow(record, change);
  assert.equal(out.renewed, true);
  assert.match(out.record, /^\| Language fa \| pass \| 0123456789abcdef \| persian-reviewer \| 2027-01-02 \|$/m);
  assert.match(out.record, /\| Language fa \| fail \| 0000000000000000 \| not \| this table \|/); // outside Verdicts
  assert.match(out.record, /\| Advisor {5}\| pass {4}\| fae6356763164372 \|/);
  assert.ok(out.record.includes(`\n${EDITS_HEADING}\n\n- 2027-01-02, Language fa: text changed in the editor by persian-reviewer (#110)`));
  const again = renewLanguageRow(out.record, { ...change, previous: '0123456789abcdef', fingerprint: 'fedcba9876543210', date: '2027-01-03' });
  assert.equal(again.record.split(EDITS_HEADING).length, 2, 'one log section');
  assert.match(again.record, /- 2027-01-03, Language fa: .*`0123456789abcdef` → `fedcba9876543210`/);
});

test('leaves the record alone when there is nothing honest to renew', () => {
  assert.deepEqual(renewLanguageRow(record, { ...change, fingerprint: 'bb4b248ac3c6ff74' }).reason, 'already current');
  assert.match(renewLanguageRow(record, { ...change, previous: '0123456789abcdef' }).reason, /did not change/);
  // The row was already stale before the push: that text was never reviewed, so no renewal.
  const unreviewed = renewLanguageRow(record, { ...change, previous: '1111111111111111' });
  assert.equal(unreviewed.renewed, false);
  assert.match(unreviewed.reason, /needs a real review/);
  assert.equal(unreviewed.record, record);
  assert.match(renewLanguageRow(record, { ...change, locale: 'fr' }).reason, /not "pass"/);
  assert.match(renewLanguageRow(record, { ...change, locale: 'es' }).reason, /no "Language es" row/);
  assert.equal(renewLanguageRow(record, { ...change, locale: 'es' }).record, record);
});

test('refuses values that do not belong in a record', () => {
  assert.throws(() => renewLanguageRow(record, { ...change, by: 'x | y' }), /GitHub login/);
  assert.throws(() => renewLanguageRow(record, { ...change, fingerprint: 'zz' }), /fingerprint/);
  assert.throws(() => renewLanguageRow(record, { ...change, previous: '' }), /fingerprint/);
  assert.throws(() => renewLanguageRow(record, { ...change, date: 'today' }), /date/);
});
