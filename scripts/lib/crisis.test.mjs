import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crisisSchema, loadCrisis, renderNumbersSection, withNumbersSection } from './crisis.mjs';

const loc = (en) => ({ en, fr: `${en} (fr)`, es: `${en} (es)`, ar: `${en} (ar)`, fa: `${en} (fa)`, pt: `${en} (pt)` });

/** A minimal valid data set: one country with one verified and one unverified line. */
function sample() {
  return {
    schemaVersion: 2,
    id: 'crisis-resources',
    lastVerified: '2026-12-10',
    reviewEvery: '6 months',
    status: 'draft',
    international: { dir: { name: 'Dir', url: 'https://dir.example', description: 'd', verified: { date: '2026-12-10', url: 'https://dir.example', method: 'read' } } },
    localeDefaults: Object.fromEntries(['en', 'fr', 'es', 'ar', 'fa', 'pt'].map((l) => [l, { emergencyRule: 'call', directory: 'dir' }])),
    localeCountries: { en: ['XX'], fr: ['XX'], es: ['XX'], ar: ['XX'], fa: ['XX'], pt: ['XX'] },
    labels: {
      numbersHeading: loc('Lines'),
      numbersIntro: loc('Checked on {date}.'),
      emergency: loc('Emergency'),
      noHelpline: loc('None yet.'),
      service: { all: loc('all emergencies') },
      topic: { distress: loc('someone to talk to') },
      hours: { always: loc('Day and night'), daily: loc('Every day, {from} to {to}') },
      cost: { free: loc('free') },
      text: loc('text {keyword} to {number}'),
      textNumber: loc('text {number}'),
      chat: loc('Online chat'),
      area: {},
    },
    countries: {
      XX: {
        name: loc('Testland'),
        emergency: [{ number: '112', service: 'all' }],
        verifiedEmergency: { date: '2026-12-10', url: 'https://gov.example', method: 'read' },
        helplines: [
          { id: 'xx-ok', name: 'Good Line', phone: '0800 123 456', sms: '555', topics: ['distress'], hours: { days: 'always' }, cost: 'free', url: 'https://good.example', status: 'verified', verified: { date: '2026-12-10', url: 'https://good.example', method: 'read' } },
          { id: 'xx-maybe', name: 'Unchecked Line', phone: '999 999', topics: ['distress'], status: 'unverified', notes: 'press only' },
        ],
      },
    },
  };
}

test('the committed crisis-resources.yml is valid and has no errors', async () => {
  const result = await loadCrisis(new Date('2026-12-10T00:00:00Z'));
  assert.ok(result, 'file exists');
  assert.deepEqual(result.problems.filter((p) => p.level === 'error'), []);
  assert.ok(result.data);
});

test('the schema refuses a verified line without a source', () => {
  const data = sample();
  delete data.countries.XX.helplines[0].verified;
  assert.equal(crisisSchema.safeParse(data).success, false);
});

test('the schema refuses unknown keys', () => {
  const data = sample();
  data.countries.XX.helplines[0].whatsapp = '123';
  assert.equal(crisisSchema.safeParse(data).success, false);
});

test('only verified lines are rendered, emergency numbers first', () => {
  const md = renderNumbersSection(crisisSchema.parse(sample()), 'en');
  assert.match(md, /### Testland/);
  assert.match(md, /\*\*Emergency\*\*: \[112\]\(tel:112\) \(all emergencies\)\./);
  assert.match(md, /\*\*Good Line\*\*: \[0800 123 456\]\(tel:0800123456\), text 555\. Someone to talk to\. Day and night, free\./);
  assert.doesNotMatch(md, /Unchecked|999 999/);
  assert.ok(md.indexOf('Emergency') < md.indexOf('Good Line'));
});

test('a country without verified lines points to the directory', () => {
  const data = sample();
  data.countries.XX.helplines[0].status = 'unverified';
  const md = renderNumbersSection(crisisSchema.parse(data), 'en');
  assert.match(md, /None yet\./);
  assert.doesNotMatch(md, /Good Line/);
});

test('emergency numbers stay hidden until they are verified', () => {
  const data = sample();
  delete data.countries.XX.verifiedEmergency;
  assert.doesNotMatch(renderNumbersSection(crisisSchema.parse(data), 'en'), /tel:112/);
});

test('RTL locales isolate phone numbers that contain spaces', () => {
  const md = renderNumbersSection(crisisSchema.parse(sample()), 'fa');
  assert.match(md, /\[⁦0800 123 456⁩\]\(tel:0800123456\)/);
  assert.match(md, /\[112\]\(tel:112\)/);
});

test('withNumbersSection replaces only the generated section', () => {
  const data = crisisSchema.parse(sample());
  const body = 'Intro\n\n## Lines\n\nold text\n\n## Next\n\nKeep me';
  const next = withNumbersSection(body, data, 'en');
  assert.ok(next);
  assert.match(next, /^Intro\n\n## Lines\n\nChecked on/);
  assert.match(next, /## Next\n\nKeep me$/);
  assert.doesNotMatch(next, /old text/);
  assert.equal(withNumbersSection(next, data, 'en'), next, 'idempotent');
  assert.equal(withNumbersSection('no heading', data, 'en'), null);
});
