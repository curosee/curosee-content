import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import {
  checkClassroom,
  classroomGuidelineSchema,
  classroomKitHash,
  classroomKitSchema,
  countWords,
  findAvoided,
  findFormatChar,
  findGap,
  findHoursQuestion,
  findPhoneNumber,
  findTimeFigure,
} from './classroom.mjs';

const FIXTURES = fileURLToPath(new URL('../test-fixtures/classroom/', import.meta.url));
const SCRIPTS = fileURLToPath(new URL('../', import.meta.url));
const KIT_DIR = path.join(FIXTURES, 'content', 'classroom');
const GUIDELINE = path.join(FIXTURES, 'content', 'guidelines', 'classroom.yml');
const REVIEWS = path.join(FIXTURES, 'docs', 'classroom', 'reviews');
const load = (file) => yaml.load(readFileSync(file, 'utf8'), { schema: yaml.CORE_SCHEMA });

const roots = [];
after(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));

/** The fixtures as data: kits[key][locale], guideline, reviews[key], crisis (raw YAML or null). */
function fixtures() {
  /** @type {Record<string, Record<string, any>>} */
  const kits = {};
  for (const key of readdirSync(KIT_DIR)) {
    kits[key] = {};
    for (const f of readdirSync(path.join(KIT_DIR, key))) kits[key][/^index\.(\w+)\.yml$/.exec(f)[1]] = load(path.join(KIT_DIR, key, f));
  }
  /** @type {Record<string, string>} */
  const reviews = {};
  for (const f of readdirSync(REVIEWS)) reviews[f.replace(/\.md$/, '')] = readFileSync(path.join(REVIEWS, f), 'utf8');
  return { kits, guideline: load(GUIDELINE), reviews, crisis: /** @type {string | null} */ (null), extraFiles: /** @type {Record<string, string>} */ ({}) };
}

/**
 * Writes the (mutated) fixtures to a temporary repository and returns what checkClassroom reports.
 * Translations that carry a sourceHash get the current one unless `rehash` is false.
 */
async function issuesFor(mutate = (_f) => {}, { rehash = true } = {}) {
  const f = fixtures();
  mutate(f);
  const root = mkdtempSync(path.join(tmpdir(), 'classroom-'));
  roots.push(root);
  for (const [key, byLocale] of Object.entries(f.kits)) {
    const dir = path.join(root, 'content', 'classroom', key);
    mkdirSync(dir, { recursive: true });
    for (const [locale, kit] of Object.entries(byLocale)) {
      if (rehash && byLocale.fr && kit?.translation?.sourceHash) kit.translation.sourceHash = classroomKitHash(byLocale.fr);
      writeFileSync(path.join(dir, `index.${locale}.yml`), yaml.dump(kit));
    }
  }
  if (f.guideline) {
    mkdirSync(path.join(root, 'content', 'guidelines'), { recursive: true });
    writeFileSync(path.join(root, 'content', 'guidelines', 'classroom.yml'), yaml.dump(f.guideline));
  }
  if (f.crisis) {
    mkdirSync(path.join(root, 'content', 'guidelines'), { recursive: true });
    writeFileSync(path.join(root, 'content', 'guidelines', 'crisis-resources.yml'), f.crisis);
  }
  mkdirSync(path.join(root, 'docs', 'classroom', 'reviews'), { recursive: true });
  for (const [key, text] of Object.entries(f.reviews)) {
    const fr = f.kits[key]?.fr;
    const current = rehash && fr ? text.replace(/`[0-9a-f]{16}`/g, `\`${classroomKitHash(fr)}\``) : text;
    writeFileSync(path.join(root, 'docs', 'classroom', 'reviews', `${key}.md`), current);
  }
  for (const [rel, text] of Object.entries(f.extraFiles)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), text);
  }
  const issues = await checkClassroom(root);
  const show = (i) => `${path.relative(root, i.file)}: ${i.message}`;
  return { errors: issues.filter((i) => i.level === 'error').map(show), warnings: issues.filter((i) => i.level === 'warning').map(show), root };
}

const both = (f, key, fn) => ['fr', 'en'].forEach((l) => fn(f.kits[key][l], l));
const sleep = (f) => f.kits['my-sleep'];
const challenge = (f) => f.kits['class-challenge'];
const meeting = (f) => f.kits['parents-meeting'];
const words = (n, word = 'mot') => Array(n).fill(word).join(' ');
const CRISIS = 'countries:\n  FR:\n    emergency:\n      - { number: "112" }\n      - { number: "15" }\n    helplines:\n      - phone: "119"\n      - phone: "3018"\n  IR:\n    emergency:\n      - { number: "123" }\n';
const PROGRAMME = { place: 'France · CP · Sciences et technologie (2026)', text: 'Une ligne du programme.', url: 'https://example.org/programme' };

// ---------------------------------------------------------------------------------------------------------------------
// Good fixtures and empty repositories

test('the fixture kits (one per kind, in fr and en) and classroom.yml pass with no errors or warnings', async () => {
  const { errors, warnings } = await issuesFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
});

test('every fixture file matches the schemas on its own', () => {
  const f = fixtures();
  for (const byLocale of Object.values(f.kits)) {
    for (const kit of Object.values(byLocale)) assert.deepEqual(classroomKitSchema.safeParse(kit).error?.issues ?? [], []);
  }
  assert.deepEqual(classroomGuidelineSchema.safeParse(f.guideline).error?.issues ?? [], []);
});

test('a repository without content/classroom and classroom.yml passes silently', async () => {
  assert.deepEqual(await checkClassroom('/nonexistent'), []);
  const { errors, warnings } = await issuesFor((f) => {
    f.kits = {};
    f.guideline = null;
    f.reviews = {};
  });
  assert.deepEqual([...errors, ...warnings], []);
});

test('classroom.yml without any kit is still checked', async () => {
  const { errors } = await issuesFor((f) => {
    f.kits = {};
    f.guideline.claims[0].verdict = 'maybe';
  });
  assert.match(errors.join('\n'), /classroom\.yml: claims\.0\.verdict/);
});

// ---------------------------------------------------------------------------------------------------------------------
// Each rule fails on a broken fixture. [name, mutate, expected error]

/** @type {[string, (f: ReturnType<typeof fixtures>) => void, RegExp][]} */
const failures = [
  // Strict schema and limits
  ['an unknown key', (f) => (sleep(f).fr.note = 'x'), /index\.fr\.yml: \(root\): Unrecognized key/],
  ['an unknown key in a pupil block', (f) => (sleep(f).fr.pupil.a.blocks[0].colour = 'red'), /pupil\.a\.blocks\.0: Unrecognized key/],
  ['an unknown block type', (f) => (sleep(f).fr.pupil.a.blocks[0].type = 'gap'), /pupil\.a\.blocks\.0/],
  ['a title over 50 characters', (f) => (sleep(f).fr.title = 'a'.repeat(51)), /index\.fr\.yml: title: .*50/],
  ['a bigIdea over 120 characters', (f) => (sleep(f).fr.bigIdea = 'a'.repeat(121)), /bigIdea: .*120/],
  ['a description under 120 characters', (f) => (sleep(f).fr.description = 'a'.repeat(119)), /description: .*120/],
  ['a description over 160 characters', (f) => (sleep(f).fr.description = 'a'.repeat(161)), /description: .*160/],
  ['minutes under 20', (f) => both(f, 'my-sleep', (k) => (k.minutes = 15)), /minutes: .*20/],
  ['minutes over 60', (f) => both(f, 'my-sleep', (k) => (k.minutes = 61)), /minutes: .*60/],
  ['a teacher goal over 160 characters', (f) => (sleep(f).fr.teacher.goal = 'a'.repeat(161)), /teacher\.goal: .*160/],
  ['seven materials', (f) => (sleep(f).fr.teacher.materials = Array(7).fill('Une feuille')), /teacher\.materials: .*6/],
  ['a step title over 50 characters', (f) => (sleep(f).fr.teacher.parts[0].steps[0].title = 'a'.repeat(51)), /steps\.0\.title: .*50/],
  ['a step over 320 characters', (f) => (sleep(f).fr.teacher.parts[0].steps[0].do = 'a'.repeat(321)), /steps\.0\.do: .*320/],
  ['four questions in a step', (f) => (sleep(f).fr.teacher.parts[0].steps[0].ask = ['Un ?', 'Deux ?', 'Trois ?', 'Quatre ?']), /steps\.0\.ask: .*3/],
  ['a question over 120 characters', (f) => (sleep(f).fr.teacher.parts[0].steps[0].ask = ['a'.repeat(121)]), /steps\.0\.ask\.0: .*120/],
  ['two steps in a part', (f) => sleep(f).fr.teacher.parts[0].steps.splice(2), /parts\.0\.steps: .*3/],
  ['eight steps in a part', (f) => sleep(f).fr.teacher.parts[0].steps.push(...sleep(f).fr.teacher.parts[0].steps.slice(0, 2)), /parts\.0\.steps: .*7/],
  ['a level note over 240 characters', (f) => (sleep(f).fr.teacher.levels.a = 'a'.repeat(241)), /teacher\.levels\.a: .*240/],
  ['no watch-for line', (f) => (sleep(f).fr.teacher.watchFor = []), /teacher\.watchFor: .*1/],
  ['five watch-for lines', (f) => (sleep(f).fr.teacher.watchFor = Array(5).fill('Une chose')), /teacher\.watchFor: .*4/],
  ['six why paragraphs', (f) => (sleep(f).fr.teacher.why = Array(6).fill({ text: 'Une raison.' })), /teacher\.why: .*5/],
  ['a why paragraph over 320 characters', (f) => (sleep(f).fr.teacher.why[0].text = 'a'.repeat(321)), /why\.0\.text: .*320/],
  ['seven programme lines', (f) => (sleep(f).fr.programme = Array(7).fill(PROGRAMME)), /programme: .*6/],
  ['a programme link that is not https', (f) => (sleep(f).fr.programme = [{ ...PROGRAMME, url: 'http://example.org/' }]), /programme\.0\.url/],
  ['a programme line without a link', (f) => (sleep(f).fr.programme = [{ place: PROGRAMME.place, text: PROGRAMME.text }]), /programme\.0\.url/],
  ['a programme quote over 240 characters', (f) => (sleep(f).fr.programme = [{ ...PROGRAMME, text: 'a'.repeat(241) }]), /programme\.0\.text: .*240/],
  ['thirteen claims', (f) => (sleep(f).fr.claims = Array.from({ length: 13 }, (_, i) => `claim-${i}`)), /claims: .*12/],
  ['a sticker as an icon (glyphs only)', (f) => (sleep(f).fr.icon = 'sticker-moon'), /index\.fr\.yml: icon/],
  ['a say block over 200 characters', (f) => (sleep(f).fr.pupil.a.blocks[0].text = 'a'.repeat(201)), /blocks\.0\.text: .*200/],
  ['a prompt over 120 characters', (f) => (sleep(f).fr.pupil.a.blocks[4].prompt = 'a'.repeat(121)), /blocks\.4\.prompt: .*120/],
  ['an option label over 40 characters', (f) => (sleep(f).fr.pupil.a.blocks[2].options[0].label = 'a'.repeat(41)), /options\.0\.label: .*40/],
  ['a goal with neither options nor lines', (f) => Object.assign(sleep(f).fr.pupil.b.blocks[4], { options: [], lines: 0 }), /blocks\.4\.lines: a goal needs options or lines/],
  ['a draftReason over 200 characters', (f) => (sleep(f).fr.draftReason = 'a'.repeat(201)), /draftReason: .*200/],
  ['one pupil block', (f) => sleep(f).fr.pupil.a.blocks.splice(1), /pupil\.a\.blocks: .*2/],
  ['seven pupil blocks', (f) => sleep(f).fr.pupil.b.blocks.push({ id: 'more', type: 'say', text: 'Encore.' }), /pupil\.b\.blocks: .*6/],
  ['a write block with seven lines', (f) => (sleep(f).fr.pupil.b.blocks[3].lines = 7), /blocks\.3\.lines: .*6/],
  ['a choose block with one option', (f) => sleep(f).fr.pupil.a.blocks[2].options.splice(1), /blocks\.2\.options: .*2/],
  ['a goal block with five options', (f) => (sleep(f).fr.pupil.b.blocks[4].options = Array(5).fill({ label: 'Lire' })), /blocks\.4\.options: .*4/],
  ['a draw block with an unknown size', (f) => (sleep(f).fr.pupil.a.blocks[4].size = 'xl'), /blocks\.4\.size/],
  ['an unknown icon', (f) => (sleep(f).fr.pupil.a.blocks[2].options[0].icon = 'glyph-dragon'), /options\.0\.icon/],
  ['four poster lines', (f) => (sleep(f).fr.poster.lines = ['Un.', 'Deux.', 'Trois.', 'Quatre.']), /poster\.lines: .*3/],
  ['seven write-in lines on the poster', (f) => (sleep(f).fr.poster.writeIn = 7), /poster\.writeIn: .*6/],
  ['a tracker of six days', (f) => both(f, 'my-sleep', (k) => (k.tracker.days = 6)), /tracker\.days: .*5, 7 or 10/],
  ['a family message over 240 characters', (f) => (sleep(f).fr.family.message = 'a'.repeat(241)), /family\.message: .*240/],
  ['one together step', (f) => sleep(f).fr.family.together.steps.splice(1), /family\.together\.steps: .*2/],
  ['five together steps', (f) => (sleep(f).fr.family.together.steps = Array(5).fill('Une étape.')), /family\.together\.steps: .*4/],
  ['four family choices', (f) => (challenge(f).fr.family.choices = ['Un.', 'Deux.', 'Trois.', 'Quatre.']), /family\.choices: .*3/],
  ['nine pages to show', (f) => (sleep(f).fr.show = Array(9).fill({ title: 'Page', text: 'Texte.' })), /show: .*8/],
  ['Markdown in a say block', (f) => (sleep(f).fr.pupil.a.blocks[0].text = 'Dors **bien**.'), /blocks\.0\.text: must be plain text/],
  ['a link in a family message', (f) => (sleep(f).fr.family.message = 'Voir https://example.org pour la suite.'), /family\.message: must not contain a link/],
  ['a line break in a step', (f) => (sleep(f).fr.teacher.parts[0].steps[0].do = 'Un.\nDeux.'), /steps\.0\.do: must be one line/],
  ['a duplicate block id in a level', (f) => (sleep(f).fr.pupil.a.blocks[1].id = 'question'), /pupil\.a\.blocks: block id "question" is used twice/],
  ['a status other than pilot or published', (f) => (sleep(f).fr.status = 'reviewed'), /status/],
  ['a kit that is not written in French first', (f) => (sleep(f).fr.sourceLocale = 'en'), /sourceLocale/],

  // Parts by kind
  ['a session with two parts', (f) => sleep(f).fr.teacher.parts.push({ title: 'Deux', steps: sleep(f).fr.teacher.parts[0].steps }), /teacher\.parts: a session has 1 part/],
  ['a session without a poster', (f) => delete sleep(f).fr.poster, /poster: a session needs a poster/],
  ['a session without a pupil sheet', (f) => delete sleep(f).fr.pupil, /pupil: a session needs a pupil sheet/],
  ['a session without a family sheet', (f) => delete sleep(f).fr.family, /family: /],
  ['a session without claims', (f) => (sleep(f).fr.claims = []), /claims: a session names at least one claim/],
  ['a session without level notes', (f) => delete sleep(f).fr.teacher.levels, /index\.fr\.yml: teacher\.levels: /],
  ['a track block without a tracker', (f) => delete sleep(f).fr.tracker, /pupil\.b\.blocks\.5: a track block needs a tracker/],
  ['a meeting with a pupil sheet', (f) => (meeting(f).fr.pupil = sleep(f).fr.pupil), /pupil: a meeting has no pupil sheet/],
  ['a meeting with a poster', (f) => (meeting(f).fr.poster = sleep(f).fr.poster), /poster: a meeting has no poster/],
  ['a meeting with a tracker', (f) => (meeting(f).fr.tracker = sleep(f).fr.tracker), /tracker: a meeting has no tracker/],
  ['a meeting without level notes (the app needs them for every kind)', (f) => delete meeting(f).fr.teacher.levels, /parents-meeting\/index\.fr\.yml: teacher\.levels: /],
  ['a meeting with two parts', (f) => meeting(f).fr.teacher.parts.push(meeting(f).fr.teacher.parts[0]), /teacher\.parts: a meeting has 1 part/],
  ['a challenge with one part', (f) => challenge(f).fr.teacher.parts.splice(1), /teacher\.parts: a challenge has 3 parts/],
  ['a challenge part without a title', (f) => delete challenge(f).fr.teacher.parts[1].title, /teacher\.parts\.1\.title: needed when there is more than one part/],
  ['a challenge without a tracker', (f) => delete challenge(f).fr.tracker, /tracker: a challenge needs a tracker/],
  ['a challenge tracker of seven days', (f) => (challenge(f).fr.tracker.days = 7), /tracker\.days: a challenge tracker has 10 days/],
  ['a challenge level without a track block', (f) => challenge(f).fr.pupil.a.blocks.splice(1, 1, { id: 'say', type: 'say', text: 'Bravo.' }), /pupil\.a\.blocks: a challenge needs a track block/],
  ['a challenge family sheet without choices', (f) => delete challenge(f).fr.family.choices, /family\.choices: a challenge family sheet has 2 or 3 choices/],

  // Languages
  ['a kit without a French file', (f) => delete sleep(f).fr, /my-sleep: index\.fr\.yml is missing/],
  ['a translation of another kind', (f) => (sleep(f).en.kind = 'meeting'), /index\.en\.yml: kind "meeting" differs from index\.fr\.yml/],
  ['a translation with other block ids', (f) => (sleep(f).en.pupil.a.blocks[0].id = 'ask'), /index\.en\.yml: pupil\.a blocks differ from index\.fr\.yml/],
  ['a translation with blocks in another order', (f) => sleep(f).en.pupil.b.blocks.reverse(), /index\.en\.yml: pupil\.b blocks differ/],
  ['a translation with another block type', (f) => {
    const block = sleep(f).en.pupil.a.blocks[0];
    delete block.text;
    Object.assign(block, { type: 'track', prompt: 'Tick.' });
  }, /pupil\.a blocks differ/],
  ['a translation with a block dropped', (f) => sleep(f).en.pupil.a.blocks.pop(), /pupil\.a blocks differ/],
  ['a translation whose fact names another claim', (f) => (sleep(f).en.pupil.b.blocks[1].claim = 'screens-in-bedroom'), /pupil\.b blocks differ/],
  ['a translation without a sourceHash', (f) => (sleep(f).en.translation = { status: 'machine' }), /index\.en\.yml: translation\.sourceHash is missing \(npm run classroom:hash/],
  ['a translation marked as the source', (f) => (sleep(f).en.translation = { status: 'source' }), /index\.en\.yml: translation\.status is "source" but the source is index\.fr\.yml/],
  ['a French file that is not the source', (f) => (sleep(f).fr.translation = { status: 'machine', sourceHash: '0123456789abcdef' }), /index\.fr\.yml: the French file must have translation\.status: source/],
  ['a translationKey that is not the folder name', (f) => (sleep(f).en.translationKey = 'my-night'), /translationKey "my-night" must equal the folder name "my-sleep"/],

  // Word budgets
  ['a level a sheet over 70 words', (f) => (sleep(f).fr.pupil.a.blocks[0].text = `${words(30)}.`), /pupil\.a: \d+ words, at most 70/],
  ['a level b sheet over 200 words', (f) => {
    const b = sleep(f).fr.pupil.b;
    b.title = words(10);
    b.blocks[0].text = `${words(49)}.`;
    for (const i of [3, 4, 5]) b.blocks[i].prompt = `${words(29)}.`;
    b.blocks[4].options = Array(4).fill({ label: words(10) });
  }, /pupil\.b: \d+ words, at most 200/],
  ['a fact that pushes a sheet over its budget (the statement counts)', (f) => (f.guideline.claims[0].statement.fr = `${words(38, 'il')}.`), /index\.fr\.yml: pupil\.a: \d+ words, at most 70/],
  ['session steps over 330 words', (f) => sleep(f).fr.teacher.parts[0].steps.forEach((s) => (s.do = `${words(60, 'le')}.`)), /teacher\.parts: the steps of a session have \d+ words, at most 330 \(one page\)/],

  // Claims
  ['an unknown claim id', (f) => both(f, 'my-sleep', (k) => k.claims.push('dopamine')), /claims: unknown claim "dopamine"/],
  ['a fact whose claim is not in the kit claims', (f) => both(f, 'my-sleep', (k) => (k.pupil.a.blocks[1].claim = 'move-every-day')), /pupil\.a\.blocks\.1\.claim: "move-every-day" is not in the kit’s claims/],
  ['a poster claim not in the kit claims', (f) => (sleep(f).fr.poster.claim = 'move-every-day'), /poster\.claim: "move-every-day" is not in the kit’s claims/],
  ['a family claim not in the kit claims', (f) => (sleep(f).fr.family.claim = 'move-every-day'), /family\.claim: "move-every-day" is not in the kit’s claims/],
  ['a why claim not in the kit claims', (f) => (sleep(f).fr.teacher.why[0].claim = 'move-every-day'), /teacher\.why\.0\.claim: "move-every-day" is not in the kit’s claims/],
  ['a claim with no statement in the kit language', (f) => delete f.guideline.claims[0].statement.en, /index\.en\.yml: claim "sleep-need" has no statement and teacherNote in en/],
  ['a claim with no teacherNote in the kit language', (f) => delete f.guideline.claims[0].teacherNote.en, /index\.en\.yml: claim "sleep-need" has no statement and teacherNote in en/],
  ['kits but no classroom.yml', (f) => (f.guideline = null), /content\/guidelines\/classroom\.yml is missing/],

  // Figures, words to avoid, phone numbers, gaps
  ['an hour figure in a family message', (f) => (sleep(f).fr.family.message = 'Votre enfant a besoin de 10 heures de sommeil chaque nuit, et nous en avons parlé.'), /family\.message: "10 heures"/],
  ['an hour figure in words on the poster', (f) => (sleep(f).en.poster.lines = ['Screens off two hours before bed.']), /index\.en\.yml: poster\.lines\.0: "two hours"/],
  ['a minute figure in a pupil prompt', (f) => (sleep(f).fr.pupil.b.blocks[3].prompt = 'Écris ce que tu fais 30 minutes avant de dormir.'), /pupil\.b\.blocks\.3\.prompt: "30 minutes"/],
  ['a clock time on the tracker', (f) => (sleep(f).fr.tracker.how = 'Chaque soir à 20h30, on éteint.'), /tracker\.how: "20h"/],
  ['one hour in a together step', (f) => (sleep(f).en.family.together.steps[0] = 'Screens off an hour before bed.'), /family\.together\.steps\.0: "an hour"/],
  ['a word to avoid in a family message', (f) => (sleep(f).fr.family.message = 'Votre enfant a parlé en classe de l’addiction aux écrans, et de ce qui aide à dormir le soir.'), /family\.message: "addiction" is a word to avoid \(classroom\.yml avoid\.fr\)/],
  ['a word to avoid on the poster', (f) => (sleep(f).en.poster.headline = 'Our detox week'), /poster\.headline: "detox" is a word to avoid/],
  ['a word to avoid in a pupil option', (f) => (sleep(f).fr.pupil.a.blocks[2].options[0].label = 'Pas accro'), /options\.0\.label: "accro" is a word to avoid/],
  ['a word to avoid in the tracker', (f) => (sleep(f).fr.tracker.title = 'Notre détox'), /tracker\.title: "détox" is a word to avoid/],
  ['a word to avoid in a claim statement', (f) => (f.guideline.claims[0].statement.fr = 'Les enfants accros dorment moins.'), /classroom\.yml: claims\.0\.statement\.fr: "accros" is a word to avoid/],
  ['a phone number in a step', (f) => (sleep(f).fr.teacher.parts[0].steps[0].do = 'Si besoin, appelez le 01 23 45 67 89.'), /steps\.0\.do: "01 23 45 67 89" looks like a phone number/],
  ['an international phone number in a watch-for line', (f) => (sleep(f).en.teacher.watchFor[0] = 'Call +1 800 555 0100 if worried.'), /watchFor\.0: "\+1 800 555 0100" looks like a phone number/],
  ['a help-line number from crisis-resources.yml', (f) => {
    f.crisis = 'countries:\n  FR:\n    helplines:\n      - phone: "3018"\n';
    sleep(f).fr.teacher.watchFor[0] = 'En cas de harcèlement en ligne, appelez le 3018.';
  }, /watchFor\.0: "3018" is a help-line number/],
  ['a phone number in the safeguarding box', (f) => f.guideline.safeguarding.fr.push('Appelez le 06 12 34 56 78.'), /classroom\.yml: safeguarding\.fr\.3: "06 12 34 56 78" looks like a phone number/],
  ['a gap to fill in a say block', (f) => (sleep(f).fr.pupil.a.blocks[0].text = 'Je dors dans ___ chambre.'), /pupil\.a\.blocks\.0\.text: fill-in-the-gap/],
  ['dots to fill in a prompt', (f) => (sleep(f).fr.pupil.b.blocks[3].prompt = 'Je m’endors quand ..........'), /pupil\.b\.blocks\.3\.prompt: fill-in-the-gap/],

  // Review records
  ['a published kit without a review record', (f) => delete f.reviews['my-sleep'], /my-sleep: no review record docs\/classroom\/reviews\/my-sleep\.md/],

  // classroom.yml
  ['a claim without sources', (f) => (f.guideline.claims[0].sources = []), /classroom\.yml: claims\.0\.sources/],
  ['a claim source that is not https', (f) => (f.guideline.claims[0].sources[0].url = 'http://doi.org/x'), /claims\.0\.sources\.0\.url/],
  ['a claim source read in an unknown way', (f) => (f.guideline.claims[0].sources[0].read = 'skimmed'), /claims\.0\.sources\.0\.read/],
  ['a claim without a French statement', (f) => delete f.guideline.claims[2].statement.fr, /claims\.2\.statement\.fr/],
  ['two claims with the same id', (f) => (f.guideline.claims[1].id = 'sleep-need'), /classroom\.yml: claim id "sleep-need" is used twice/],
  ['an unknown key in classroom.yml', (f) => (f.guideline.prizes = []), /classroom\.yml: \(root\): Unrecognized key/],
  ['classroom.yml without schemaVersion and id', (f) => (delete f.guideline.schemaVersion, delete f.guideline.id), /classroom\.yml: schemaVersion: [\s\S]*classroom\.yml: id: /],
  ['five safeguarding paragraphs', (f) => (f.guideline.safeguarding.fr = Array(5).fill('Écoutez.')), /safeguarding\.fr: .*4/],
  ['nine sources for a claim', (f) => (f.guideline.claims[0].sources = Array(9).fill(f.guideline.claims[0].sources[0])), /claims\.0\.sources: .*8/],
  ['a year range in a teacher note (the app refuses 8 digits in a row as a phone number)', (f) => (f.guideline.claims[0].teacherNote.en = 'The 2026-2027 programme says so.'), /claims\.0\.teacherNote\.en: .*8 or more digits/],
  ['no safeguarding box in a kit language', (f) => delete f.guideline.safeguarding.en, /index\.en\.yml: classroom\.yml has no safeguarding box in en/],
  ['no avoid list in a kit language', (f) => delete f.guideline.avoid.en, /index\.en\.yml: classroom\.yml has no avoid list in en/],

  // Round 2: format alignment with the app
  ['a show page claim not in the kit claims', (f) => (sleep(f).fr.show = [{ title: 'Le fait', text: 'Lisez-le ensemble.', claim: 'move-every-day' }]), /show\.0\.claim: "move-every-day" is not in the kit’s claims/],
  ['family choices on a session', (f) => (sleep(f).fr.family.choices = ['Un soir.', 'Deux soirs.']), /my-sleep\/index\.fr\.yml: family\.choices: only a challenge family sheet has choices/],
  ['family choices on a meeting', (f) => (meeting(f).fr.family.choices = ['Un soir.', 'Deux soirs.']), /parents-meeting\/index\.fr\.yml: family\.choices: only a challenge family sheet has choices/],
  ['a related printable that does not exist', (f) => (sleep(f).fr.family.related = 'no-such-sheet'), /family\.related: "no-such-sheet" is not a known printable/],
  ['a teacher step that reads three claims', (f) => (sleep(f).fr.teacher.parts[0].steps[3].read = ['sleep-need', 'screens-in-bedroom', 'sleep-need']), /steps\.3\.read: .*2/],
  ['a teacher step that reads a claim not in the kit claims', (f) => (sleep(f).fr.teacher.parts[0].steps[3].read = ['move-every-day']), /teacher\.parts\.0\.steps\.3\.read\.0: "move-every-day" is not in the kit’s claims/],
  ['a board line over 120 characters', (f) => (sleep(f).fr.teacher.parts[0].steps[1].board = 'a'.repeat(121)), /steps\.1\.board: .*120/],
  ['a board line counted in the teacher budget', (f) => {
    const steps = sleep(f).fr.teacher.parts[0].steps;
    steps.forEach((s) => (s.do = `${words(50, 'le')}.`));
    steps.forEach((s) => (s.board = `${words(10, 'la')}.`));
  }, /the steps of a session have \d+ words, at most 330/],
  ['an hour figure on the board (pupils read it)', (f) => (sleep(f).fr.teacher.parts[0].steps[1].board = 'Dormir 10 heures'), /steps\.1\.board: "10 heures"/],

  // Round 2: drift between languages
  ['a translation with other tracker days', (f) => (sleep(f).en.tracker.days = 7), /index\.en\.yml: tracker\.days 7 differs from index\.fr\.yml \(5\)/],
  ['a translation with another claims list', (f) => sleep(f).en.claims.pop(), /index\.en\.yml: claims differ from index\.fr\.yml/],
  ['a translation with another status', (f) => (sleep(f).en.status = 'published'), /index\.en\.yml: status "published" differs from index\.fr\.yml \("pilot"\)/],
  ['a translation whose poster claim differs', (f) => (sleep(f).en.poster.claim = 'screens-in-bedroom'), /index\.en\.yml: poster\.claim differs from index\.fr\.yml/],
  ['a translation whose family claim differs', (f) => delete sleep(f).en.family.claim, /index\.en\.yml: family\.claim differs from index\.fr\.yml/],
  ['a translation whose why claims differ', (f) => delete sleep(f).en.teacher.why[0].claim, /index\.en\.yml: teacher\.why claims differ from index\.fr\.yml/],
  ['a translation whose show claims differ', (f) => {
    sleep(f).fr.show = [{ title: 'Le fait', text: 'Lisez-le ensemble.', claim: 'sleep-need' }];
    sleep(f).en.show = [{ title: 'The fact', text: 'Read it together.' }];
  }, /index\.en\.yml: show claims differ from index\.fr\.yml/],
  ['a translation whose read claims differ', (f) => {
    sleep(f).fr.teacher.parts[0].steps[3].read = ['sleep-need'];
    sleep(f).en.teacher.parts[0].steps[3].read = ['screens-in-bedroom'];
  }, /index\.en\.yml: teacher read claims differ from index\.fr\.yml/],

  // Round 2: review records hold passing Safety and Sources rows for the current French text
  ['a review record that is a folder', (f) => {
    delete f.reviews['my-sleep'];
    f.extraFiles['docs/classroom/reviews/my-sleep.md/notes.md'] = 'x';
  }, /my-sleep: the review record docs\/classroom\/reviews\/my-sleep\.md is not a file/],
  ['a review record whose Safety row is pending', (f) => (f.reviews['my-sleep'] = f.reviews['my-sleep'].replace(/\| Safety \| pass \|/, '| Safety | pending |')), /reviews\/my-sleep\.md: no passing Safety row for the current French text \(Text `[0-9a-f]{16}`/],
  ['a review record without a Sources row', (f) => (f.reviews['my-sleep'] = f.reviews['my-sleep'].replace(/^\| Sources \|.*\n/m, '')), /reviews\/my-sleep\.md: no passing Sources row/],

  // Round 2: help numbers, invisible characters, phone shapes, hour figures, questions, gaps, words to avoid
  ['a help number in a family message, followed by words', (f) => {
    f.crisis = CRISIS;
    sleep(f).fr.family.message = 'Si votre enfant a peur, appelez le 119 sans attendre et parlez-en avec lui le soir même.';
  }, /family\.message: "119" is a help-line number/],
  ['an emergency number in a pupil text, followed by words', (f) => {
    f.crisis = CRISIS;
    sleep(f).fr.pupil.a.blocks[0].text = 'Appelle le 112 tout de suite.';
  }, /pupil\.a\.blocks\.0\.text: "112" is a help-line number/],
  ['a help number after "le" in teacher text, even followed by words', (f) => {
    f.crisis = CRISIS;
    sleep(f).fr.teacher.watchFor[0] = 'En cas de danger, appelez le 119 sans attendre.';
  }, /watchFor\.0: "119" is a help-line number/],
  ['a zero-width space in a pupil text', (f) => (sleep(f).fr.pupil.a.blocks[0].text = 'Je dors 10​heures.'), /pupil\.a\.blocks\.0\.text: invisible character U\+200B/],
  ['a soft hyphen in teacher text', (f) => (sleep(f).fr.teacher.goal = 'Chaque élève choisit une habi­tude du soir.'), /teacher\.goal: invisible character U\+00AD/],
  ['a zero-width non-joiner in French', (f) => (sleep(f).fr.title = 'Mon‌sommeil'), /index\.fr\.yml: title: invisible character U\+200C/],
  ['a byte order mark in a field outside the text list', (f) => (sleep(f).fr.draftReason = '﻿À revoir.'), /draftReason: invisible character U\+FEFF/],
  ['an invisible character in classroom.yml', (f) => (f.guideline.safeguarding.fr[0] = 'Écoutez⁠calmement.'), /classroom\.yml: safeguarding\.fr\.0: invisible character U\+2060/],
  ['a phone number with slashes in a family slip', (f) => (sleep(f).fr.family.slip = 'Rappel au 01/23/45/67/89.'), /family\.slip: .*looks like a phone number/],
  ['a question that asks for hours', (f) => (sleep(f).fr.pupil.b.blocks[3].prompt = 'Combien d’heures dors-tu chaque nuit ?'), /pupil\.b\.blocks\.3\.prompt: "combien d’heures": kits never ask children or families for hours or minutes/],
  ['a teacher question that asks for a bedtime', (f) => (sleep(f).en.teacher.parts[0].steps[1].ask = ['What time do you go to bed?']), /index\.en\.yml: teacher\.parts\.0\.steps\.1\.ask\.0: "what time": kits never ask/],
  ['an option list that asks for minutes on screens', (f) => (sleep(f).en.pupil.a.blocks[2].prompt = 'How many minutes do you spend on screens?'), /pupil\.a\.blocks\.2\.prompt: "how many minutes"/],

  // Round 3
  ['a two-digit emergency number after a call word, followed by words', (f) => (sleep(f).fr.pupil.a.blocks[0].text = 'Appelle le 15 tout de suite.'), /pupil\.a\.blocks\.0\.text: "15" .*(help-line|phone)/],
  ['a two-digit number two words after a call word on the board', (f) => (sleep(f).fr.teacher.parts[0].steps[1].board = 'Téléphone au 17 si tu as peur.'), /steps\.1\.board: "17"/],
  ['a Hangul filler between a number and an hour word', (f) => (sleep(f).fr.pupil.a.blocks[0].text = 'Je dors 2\u3164heures.'), /pupil\.a\.blocks\.0\.text: invisible character U\+3164/],
  ['a Cyrillic letter inside a Latin word', (f) => (sleep(f).en.poster.headline = 'No \u0430ddiction here'), /index\.en\.yml: poster\.headline: "\u0430ddiction" mixes Latin with Cyrillic or Greek letters/],
  ['a mixed-script word in teacher text', (f) => (sleep(f).en.teacher.goal = 'Each pupil chooses an evening h\u0430bit to try for five days.'), /teacher\.goal: ".*" mixes Latin with Cyrillic or Greek/],
  ['a hyphenated hour figure on the poster', (f) => (sleep(f).en.poster.lines = ['A two\u2011hour break.']), /poster\.lines\.0: "two.hour"/],
  ['one word between the number and the hour word', (f) => (sleep(f).fr.family.message = 'Éteignez les écrans deux bonnes heures avant le coucher, et parlez ensemble de la journée.'), /family\.message: "deux bonnes heures"/],
  ['a question about screen time', (f) => (sleep(f).en.pupil.b.blocks[3].prompt = 'How much screen time do you have?'), /pupil\.b\.blocks\.3\.prompt: "how much screen time": kits never ask/],
  ['a gap made of other underscores', (f) => (sleep(f).fr.pupil.a.blocks[0].text = 'Je dors dans ‗‗‗ chambre.'), /pupil\.a\.blocks\.0\.text: fill-in-the-gap/],
  ['a word to avoid with a capital, an elision and a plural', (f) => (sleep(f).fr.poster.headline = 'Pas d’Accros chez nous'), /poster\.headline: "Accros" is a word to avoid/],
  ['a prefix entry (addict*) matches longer words', (f) => (sleep(f).fr.family.message = 'Votre enfant a parlé en classe de comportements addictifs et de ce qui aide à dormir le soir.'), /family\.message: "addictifs" is a word to avoid/],

  // Layout
  ['a stray file in content/classroom', (f) => (f.extraFiles['content/classroom/notes.md'] = 'x'), /content\/classroom\/notes\.md: unexpected file/],
  ['a file for an unknown language', (f) => (f.extraFiles['content/classroom/my-sleep/index.de.yml'] = 'x: 1'), /index\.de\.yml: unexpected file/],
  ['a kit folder that is not kebab-case', (f) => (f.kits.My_Sleep = f.kits['my-sleep']), /My_Sleep: the kit key must be ASCII kebab-case/],
];

for (const [name, mutate, expected] of failures) {
  test(`fails on: ${name}`, async () => {
    const { errors } = await issuesFor(mutate);
    assert.match(errors.join('\n'), expected);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// What must pass

test('a stale translation fails, naming both hashes', async () => {
  const { errors } = await issuesFor(
    (f) => {
      sleep(f).en.translation.sourceHash = classroomKitHash(sleep(f).fr);
      sleep(f).fr.title = 'Mon sommeil à moi';
    },
    { rehash: false },
  );
  assert.match(errors.join('\n'), /index\.en\.yml: translation is stale: the French file changed since \(sourceHash [0-9a-f]{16}, now [0-9a-f]{16}; npm run classroom:hash/);
});

test('teacher text may hold figures and the words to avoid (the source checker reads it)', async () => {
  const { errors } = await issuesFor((f) => {
    sleep(f).fr.teacher.parts[0].steps[3].do = 'Lisez le fait\u202F: à cet âge, 9 à 12 heures de sommeil. Personne ne parle d’addiction.';
    sleep(f).fr.teacher.watchFor[1] = 'Le mot «\u202Fdétox\u202F» n’est pas employé avec les élèves.';
  });
  assert.deepEqual(errors, []);
});

test('a year range or a date is not a phone number', async () => {
  const { errors } = await issuesFor((f) => (sleep(f).fr.teacher.parts[0].steps[0].do = 'Programme de 2026-2027, mis à jour le 2026-12-14.'));
  assert.deepEqual(errors, []);
});

test('a draft kit needs no review record, and other languages need not exist', async () => {
  const { errors } = await issuesFor((f) => {
    sleep(f).fr.draft = true;
    delete sleep(f).en;
    delete f.reviews['my-sleep'];
  });
  assert.deepEqual(errors, []);
});

test('a challenge family sheet may have 2 choices', async () => {
  const { errors } = await issuesFor((f) => both(f, 'class-challenge', (k) => k.family.choices.pop()));
  assert.deepEqual(errors, []);
});

test('a French draft hides the kit in every language: no review record needed', async () => {
  const { errors } = await issuesFor((f) => {
    sleep(f).fr.draft = true;
    delete f.reviews['my-sleep'];
  });
  assert.deepEqual(errors, []);
});

test('a draft translation alone does not hide the kit: the record is still needed', async () => {
  const { errors } = await issuesFor((f) => {
    sleep(f).en.draft = true;
    delete f.reviews['my-sleep'];
  });
  assert.match(errors.join('\n'), /my-sleep: no review record/);
});

test('a kit in French only is fine: kits are exempt from missing-locales.yml', async () => {
  const { errors } = await issuesFor((f) => {
    delete sleep(f).en;
    delete challenge(f).en;
    delete meeting(f).en;
  });
  assert.deepEqual(errors, []);
});

test('a session without a tracker or pages to show is fine', async () => {
  const { errors } = await issuesFor((f) =>
    both(f, 'my-sleep', (k) => {
      delete k.tracker;
      k.pupil.b.blocks.pop();
    }),
  );
  assert.deepEqual(errors, []);
});

test('the hash ignores status, dates, order, draft and programme lines, not the text', () => {
  const kit = fixtures().kits['my-sleep'].fr;
  const hash = classroomKitHash(kit);
  assert.match(hash, /^[0-9a-f]{16}$/);
  assert.equal(classroomKitHash({ ...kit, status: 'published', updated: '2027-01-01', order: 3, draft: true, programme: [] }), hash);
  assert.notEqual(classroomKitHash({ ...kit, bigIdea: 'Autre idée.' }), hash);
  assert.notEqual(classroomKitHash({ ...kit, pupil: { ...kit.pupil, a: { ...kit.pupil.a, title: 'Autre' } } }), hash);
});

// ---------------------------------------------------------------------------------------------------------------------
// Text rules on their own

test('words are counted in fr, en, es, ar and fa; ZWNJ does not split a word, punctuation alone is not a word', () => {
  assert.equal(countWords('What helps me sleep well?'), 5);
  assert.equal(countWords('Qu’est-ce qui m’aide à bien dormir ?'), 6);
  assert.equal(countWords('¿Qué te ayuda a dormir bien?'), 6);
  assert.equal(countWords('ما الذي يساعدني على النوم؟'), 5);
  assert.equal(countWords('می‌خواهم زود بخوابم'), 3);
  assert.equal(countWords('می‌خواهم'), 1);
  assert.equal(countWords('کتاب‌ها را بخوان'), 3);
  assert.equal(countWords('Les enfants de 6 à 12 ans'), 7);
  assert.equal(countWords('  plusieurs   espaces\tet\nlignes '), 4);
  assert.equal(countWords(' — « » ? !'), 0);
});

test('a number followed by an hour or minute word is found in every language and digit set', () => {
  const found = {
    en: ['Sleep 10 hours.', 'Off 1 hr before bed.', 'Wait 30 minutes.', 'two hours of play', 'an hour before bed', 'half an hour', 'Bed at 8 h.'],
    fr: ['Dormir 10 heures.', 'à 20h30', 'deux heures', 'une heure avant le coucher', 'une demi-heure', 'quinze minutes', '45 min'],
    es: ['Dormir 10 horas.', 'dos horas', 'una hora antes', 'media hora', '30 minutos'],
    ar: ['٩ ساعات من النوم', '10 ساعات', 'ساعتين قبل النوم', 'ساعة واحدة', 'ثلاث ساعات', 'خمس دقائق', 'نصف ساعة'],
    fa: ['۹ ساعت خواب', '۳۰ دقیقه', 'دو ساعت', 'یک ساعت قبل از خواب', 'نیم ساعت', 'ده دقیقه'],
  };
  for (const [locale, texts] of Object.entries(found)) {
    for (const text of texts) assert.ok(findTimeFigure(text), `${locale}: ${text}`);
  }
  const notFound = ['Jour 1', 'Day 10', 'cinq soirs', 'Les enfants de 6 à 12 ans', 'une minute pour respirer', 'take a minute', 'روز ۱', 'ساعت خواب', 'the hour of the story', 'Chapter 2: the night'];
  for (const text of notFound) assert.equal(findTimeFigure(text), null, text);
});

test('phone numbers are found, years and small numbers are not', () => {
  for (const text of ['01 23 45 67 89', '+33 6 12 34 56 78', '1-800-555-0100', '۰۹۱۲ ۳۴۵ ۶۷۸۹', '0800.123.456']) assert.ok(findPhoneNumber(text, new Set()), text);
  for (const text of ['2026-2027', 'le 2026-12-14', '9 à 12', 'Jour 10', 'CP, CE1, CM2', '1, 2, 3']) assert.equal(findPhoneNumber(text, new Set()), null, text);
  assert.ok(findPhoneNumber('Appelez le 119.', new Set(['119'])));
  assert.equal(findPhoneNumber('Le jour 119 du projet', new Set(['3018'])), null);
  assert.equal(findPhoneNumber('117 études suivies dans le temps', new Set(['117'])), null);
  assert.ok(findPhoneNumber('Appelez le 117 (police).', new Set(['117'])));
  assert.ok(findPhoneNumber('Appelez le 3018 pour signaler.', new Set(['3018'])));
});

test('gaps to fill in are found', () => {
  for (const text of ['Je dors dans ___ chambre.', 'Je m’endors quand .....', 'Mon objectif\u202F: _ _ _', 'Je …… le soir']) assert.ok(findGap(text), text);
  for (const text of ['Je dors bien.', 'Et après…', 'Attends...']) assert.equal(findGap(text), null, text);
});


// ---------------------------------------------------------------------------------------------------------------------
// Round 2: what must pass, and the text rules on their own

test('a show page may name a claim of the kit, and a step may read claims and give a board line', async () => {
  const { errors } = await issuesFor((f) =>
    both(f, 'my-sleep', (k, l) => {
      k.show = [{ title: l === 'fr' ? 'Le fait' : 'The fact', text: l === 'fr' ? 'Lisez-le ensemble.' : 'Read it together.', claim: 'sleep-need' }];
      k.teacher.parts[0].steps[3].read = ['sleep-need', 'screens-in-bedroom'];
    }),
  );
  assert.deepEqual(errors, []);
});

test('claim statements read aloud are not counted in the teacher budget', async () => {
  const { errors } = await issuesFor((f) => {
    f.guideline.claims[0].statement.fr = `${words(65, 'il')}.`;
    f.guideline.claims[1].statement.fr = `${words(65, 'il')}.`;
    const steps = sleep(f).fr.teacher.parts[0].steps;
    steps[0].read = ['sleep-need', 'screens-in-bedroom'];
    steps[1].read = ['sleep-need', 'screens-in-bedroom'];
    sleep(f).fr.pupil.a.blocks.splice(1, 1, { id: 'fact', type: 'say', text: 'Le sommeil compte.' });
    sleep(f).fr.pupil.b.blocks.splice(1, 2, { id: 'fact', type: 'say', text: 'Le sommeil compte.' });
    delete sleep(f).en;
  });
  assert.deepEqual(errors, []);
});

test('an avoid entry does not block a longer ordinary word', async () => {
  const { errors } = await issuesFor((f) => {
    sleep(f).fr.poster.lines = ['Accrochez le suivi au tableau.'];
    sleep(f).fr.family.together.steps[1] = 'On accroche l’affiche dans la cuisine.';
    delete sleep(f).en;
  });
  assert.deepEqual(errors, []);
});

test('a count of a help number is fine in teacher text, not in pupil text', async () => {
  const teacher = await issuesFor((f) => {
    f.crisis = CRISIS;
    sleep(f).fr.teacher.why[1].text = 'Une synthèse de 119 études le montre.';
    delete sleep(f).en;
  });
  assert.deepEqual(teacher.errors, []);
  const pupil = await issuesFor((f) => {
    f.crisis = CRISIS;
    sleep(f).fr.pupil.b.blocks[0].text = 'Une synthèse de 119 études le montre.';
  });
  assert.match(pupil.errors.join('\n'), /pupil\.b\.blocks\.0\.text: "119" is a help-line number/);
});

test('help numbers: no count exemption in child text, call words before or after a number', () => {
  const help = new Set(['119', '112', '123', '15']);
  for (const text of ['appelez le 119 sans attendre', 'Appelle le 112 tout de suite', '۱۲۳ را بگیر', '117 études']) {
    assert.ok(findPhoneNumber(text, new Set([...help, '117']), { child: true }), text);
  }
  assert.ok(findPhoneNumber('۱۲۳ را بگیر', new Set(), { child: true }), 'a Persian dial phrase after any number');
  assert.ok(findPhoneNumber('Call 911 now.', new Set()), 'a call verb before a number');
  assert.ok(findPhoneNumber('Appelez le 15.', help), 'a two-digit emergency number after a call verb');
  assert.ok(findPhoneNumber('اتصل بالرقم 123', new Set()), 'Arabic call verb');
  assert.ok(findPhoneNumber('Llama al 024.', new Set()), 'Spanish call verb');
  assert.ok(findPhoneNumber('appelez le 119 sans attendre', help), 'teacher text: "le" before a help number');
  assert.equal(findPhoneNumber('117 études suivies dans le temps', new Set(['117'])), null, 'teacher text: a count');
  assert.equal(findPhoneNumber('Le 15 mars, la classe fête le printemps.', help), null);
  assert.equal(findPhoneNumber('Appelez 12 élèves au tableau.', new Set()), null);
});

test('invisible characters are refused, except ZWNJ in Persian', () => {
  for (const [text, locale] of [['10​heures', 'fr'], ['two⁠hours', 'en'], ['add­iction', 'en'], ['﻿titre', 'fr'], ['a‮b', 'en'], ['می‌خواهم', 'ar'], ['x‍y', 'fa']]) {
    assert.ok(findFormatChar(text, locale), `${locale}: ${JSON.stringify(text)}`);
  }
  assert.equal(findFormatChar('می‌خواهم', 'fa'), null);
  assert.equal(findFormatChar('Bien dormir !', 'fr'), null, 'a narrow no-break space is a space, not a format character');
});

test('matching sees through invisible characters, full-width digits and ZWNJ', () => {
  for (const text of ['Je dors 10​heures', 'two⁠hours', '２ heures', '۲‌ساعت', '۲ ساعته', 'دو ساعته']) assert.ok(findTimeFigure(text), JSON.stringify(text));
  assert.ok(findAvoided('add­iction', ['addict*'], 'en'));
  assert.ok(findPhoneNumber('06​12​34​56​78', new Set(), { child: true }));
});

test('Arabic: tashkeel, tatweel, alef forms and the prefixes و ف ب ل ك ال', () => {
  for (const text of ['الإدمان', 'بالإدمان', 'لإدمان', 'ادمان', 'إِدْمَان', 'إدمـــان', 'وللإدمان', 'آثار الإدمان']) assert.ok(findAvoided(text, ['إدمان'], 'ar'), text);
  assert.equal(findAvoided('مدمن', ['إدمان'], 'ar'), null);
  for (const text of ['ثلاثُ ساعاتٍ', 'ساعَتين', 'وساعتين', 'خمسين دقيقة', 'بعد ثلاث ساعات']) assert.ok(findTimeFigure(text), text);
});

test('avoid: whole words and their regular forms, a trailing * for longer words', () => {
  assert.equal(findAvoided('Accrochez le suivi au tableau', ['accro'], 'fr'), null);
  assert.equal(findAvoided('On accroche l’affiche', ['accro'], 'fr'), null);
  assert.equal(findAvoided('addiction', ['addict'], 'en'), null);
  assert.equal(findAvoided('Déposez la dépendance', ['dépendant'], 'fr'), null);
  for (const [text, list, locale] of [
    ['Il est accro', ['accro'], 'fr'],
    ['Des accros', ['accro'], 'fr'],
    ['ACCRO', ['accro'], 'fr'],
    ['l’addiction', ['addiction'], 'fr'],
    ["l'addiction", ['addiction'], 'fr'],
    ['Une détox', ['detox'], 'fr'],
    ['Une detox', ['détox'], 'fr'],
    ['dépendante', ['dépendant'], 'fr'],
    ['addicted', ['addict'], 'en'],
    ['zombies', ['zombie'], 'en'],
    ['addictive', ['addict*'], 'en'],
    ['adictas', ['adicto'], 'es'],
    ['اعتیادها', ['اعتیاد'], 'fa'],
    ['اعتیاد‌ها', ['اعتیاد'], 'fa'],
    ['temps d’écran', ['temps d’écran'], 'fr'],
  ]) {
    assert.ok(findAvoided(text, list, locale), `${locale}: ${text}`);
  }
});

test('phone shapes with other separators in child text', () => {
  for (const text of ['01/23/45/67/89', '01–23–45–67–89', '01 23 45 67 89', '01,23,45,67,89', '0 6 1 2 3 4 5 6 7 8', '０１ ２３ ４５ ６７ ８９']) {
    assert.ok(findPhoneNumber(text, new Set(), { child: true }), text);
  }
  for (const text of ['1, 2, 3', 'Jour 1 à 10', '14/12/2026', '2026-2027']) assert.equal(findPhoneNumber(text, new Set(), { child: true }), null, text);
});

test('more hour figures: 13 to 19, fifty, quarters, Persian forms; Persian clocks pass', () => {
  for (const text of ['thirteen hours', 'fifty minutes', 'dix-sept heures', 'cinquante minutes', 'un quart d’heure', 'diecisiete horas', 'cincuenta minutos', 'un cuarto de hora', 'a quarter of an hour', 'سیزده ساعت', 'پنجاه دقیقه', 'ربع ساعت', 'treize heures', 'quatorze minutes', 'nineteen minutes']) {
    assert.ok(findTimeFigure(text), text);
  }
  assert.equal(findTimeFigure('یک ساعت بکش'), null, 'draw a clock');
  assert.ok(findTimeFigure('یک ساعت بازی کن'), 'play one hour');
});

test('questions that ask for hours or minutes are found in the five languages', () => {
  for (const text of ['Combien d’heures dors-tu ?', 'Combien de temps joues-tu aux jeux vidéo ?', 'À quelle heure te couches-tu ?', 'How many hours do you sleep?', 'How long do you play on the tablet?', 'What time do you go to bed?', '¿Cuántas horas duermes?', '¿A qué hora te acuestas?', 'كم ساعة تنام؟', 'في أي ساعة تنام؟', 'چند ساعت می‌خوابی؟', 'ساعت چند می‌خوابی؟']) {
    assert.ok(findHoursQuestion(text), text);
  }
  for (const text of ['Combien de livres as-tu lus ?', 'How many books?', 'Qu’est-ce qui t’aide à dormir ?', 'چند کتاب خواندی؟']) assert.equal(findHoursQuestion(text), null, text);
});

test('gaps made of other characters are found', () => {
  for (const text of ['‗‗‗', '＿＿＿', '…...', '. . . .', '_​_​_']) assert.ok(findGap(text), JSON.stringify(text));
});

// ---------------------------------------------------------------------------------------------------------------------
// Round 3

test('a call word followed within two words by a 2 to 6 digit number fails in child text, in the three digit systems', () => {
  for (const text of ['Appelle le 15 tout de suite.', 'Appelle le 17 si tu as peur.', 'appelez le 18', 'call 911', 'Compose vite le 15 maintenant.', 'Téléphone au 17 si besoin.', 'Llama al 112 ahora.', 'اتصل بالرقم ١٥ الآن', 'زنگ بزن به ۱۱۵ همین حالا', 'Dial 123456 now.']) {
    assert.ok(findPhoneNumber(text, new Set(), { child: true }), text);
  }
  assert.equal(findPhoneNumber('Appelle 3 amis pour jouer.', new Set(), { child: true }), null, 'one digit is a count');
});

test('blank-looking characters are refused and seen through', () => {
  for (const c of ['\u115F', '\u1160', '\u3164', '\uFFA0', '\u2800']) assert.ok(findFormatChar(`a${c}b`, 'fr'), c.codePointAt(0).toString(16));
  assert.ok(findTimeFigure('2\u3164heures'));
  assert.ok(findAvoided('add\u3164iction', ['addict*'], 'en'));
});

test('words that mix Latin with Cyrillic or Greek letters are found', async () => {
  const { findMixedScript } = await import('./classroom.mjs');
  assert.equal(findMixedScript('No \u0430ddiction'), '\u0430ddiction');
  assert.ok(findMixedScript('h\u03BFurs'));
  for (const text of ['Les écrans', 'Привет мир', 'Καλημέρα', 'μ is a Greek letter', 'خواب خوب']) assert.equal(findMixedScript(text), null, text);
});

test('hyphens and one word between the number and the hour word', () => {
  for (const text of ['two\u2011hour', '2\u2011h', '2-hour', 'two\u2013hours', 'deux bonnes heures avant le coucher', 'two whole hours', '۲ تا ساعت', 'trois longues minutes']) assert.ok(findTimeFigure(text), text);
  for (const text of ['une petite minute pour respirer', 'Jour 2 : on lit une histoire', 'Les enfants de 6 à 12 ans']) assert.equal(findTimeFigure(text), null, text);
});

test('amount questions fire only about screens, devices or sleep, or when they ask for hours', () => {
  for (const text of ['How much screen time do you have?', 'Combien de temps passes-tu sur les écrans ?', 'How long do you sleep?', '¿Cuánto tiempo pasas con el móvil?', 'Combien d’heures lis-tu ?', 'How many hours do you read?']) {
    assert.ok(findHoursQuestion(text), text);
  }
  for (const text of ['How long can you stand like a tree?', 'Combien de temps peux-tu tenir sur un pied ?', 'How long is the story? Then turn off the screen.', '¿Cuánto tiempo puedes saltar?']) {
    assert.equal(findHoursQuestion(text), null, text);
  }
});

test('a playground game with single digits is not a number to call', async () => {
  const help = new Set(['123', '112']);
  for (const text of ['Jouez à 1, 2, 3, soleil.', 'On compte 1 2 3 et on court.', '1, 1, 2 : on saute.']) assert.equal(findPhoneNumber(text, help, { child: true }), null, text);
  assert.ok(findPhoneNumber('0 6 1 2 3 4 5 6 7 8', help, { child: true }), 'seven digits or more still look like a phone number');
  const { errors } = await issuesFor((f) => {
    f.crisis = CRISIS;
    sleep(f).fr.pupil.a.blocks[0].text = 'Jouez à 1, 2, 3, soleil.';
    delete sleep(f).en;
  });
  assert.deepEqual(errors, []);
});

test('Persian: a clock drawn somewhere is not a duration', () => {
  for (const text of ['یک ساعت روی دیوار بکش', 'یک ساعت بزرگ روی کاغذ بکشید', 'یک ساعت بساز']) assert.equal(findTimeFigure(text), null, text);
  for (const text of ['یک ساعت بازی کن', 'یک ساعت نقاشی کن', 'یک ساعت طول بکشد', 'یک ساعت بازی کن و بعد یک نقاشی بکش']) assert.ok(findTimeFigure(text), text);
});

// ---------------------------------------------------------------------------------------------------------------------
// Scripts

test('classroom:hash records the French hash in the translations', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'classroom-hash-'));
  roots.push(root);
  cpSync(FIXTURES, root, { recursive: true });
  const en = path.join(root, 'content', 'classroom', 'my-sleep', 'index.en.yml');
  writeFileSync(en, readFileSync(en, 'utf8').replace(/sourceHash: .*/, 'sourceHash: "0000000000000000"'));
  const res = spawnSync(process.execPath, [path.join(SCRIPTS, 'classroom-hash.mjs'), 'my-sleep'], { env: { ...process.env, CONTENT_ROOT: root }, encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  const expected = classroomKitHash(load(path.join(root, 'content', 'classroom', 'my-sleep', 'index.fr.yml')));
  assert.equal(load(en).translation.sourceHash, expected);
  assert.match(res.stdout, new RegExp(`index\\.en\\.yml: sourceHash ${expected}`));
  assert.match(res.stdout, /fr [0-9a-f]{16}/);
  assert.deepEqual((await checkClassroom(root)).filter((i) => i.level === 'error' && /my-sleep/.test(i.file)), []);
});

test('content:check reports classroom errors and fails', async () => {
  const { root } = await issuesFor((f) => (sleep(f).fr.title = 'a'.repeat(51)));
  const res = spawnSync(process.execPath, [path.join(SCRIPTS, 'content-check.mjs')], { env: { ...process.env, CONTENT_ROOT: root, GITHUB_ACTIONS: '' }, encoding: 'utf8' });
  assert.equal(res.status, 1);
  assert.match(res.stdout, /content\/classroom\/my-sleep\/index\.fr\.yml\n\s+✖ error\s+title: /);
  assert.match(res.stdout, /classroom\s*│\s*3/);
});

test('the field tables in docs/classroom/format.md are generated from the schemas (npm run classroom:doc)', async () => {
  const { formatDocTables, replaceGenerated } = await import('./classroom-doc.mjs');
  const doc = readFileSync(fileURLToPath(new URL('../../docs/classroom/format.md', import.meta.url)), 'utf8');
  const tables = formatDocTables();
  assert.match(tables.kit, /\| `teacher\.parts\[\]\.steps\[\]\.read` \| no \| list 0 to 2 of key \|/);
  assert.match(tables.kit, /\| `pupil\.\{a,b\}\.blocks\[\]\.text` \(say\) \| yes \| text ≤ 200 \|/);
  assert.match(tables.guideline, /\| `avoid\.fr` \| yes \| list 1 to 100 of text ≤ 60 \|/);
  assert.equal(replaceGenerated(doc, tables), doc, 'run npm run classroom:doc');
});

test('the example kit in docs/classroom/format.md is the session fixture, word for word', () => {
  const doc = readFileSync(fileURLToPath(new URL('../../docs/classroom/format.md', import.meta.url)), 'utf8');
  const example = /## Example: a session in French[\s\S]*?```yaml\n([\s\S]*?)```/.exec(doc)?.[1];
  assert.equal(example, readFileSync(path.join(KIT_DIR, 'my-sleep', 'index.fr.yml'), 'utf8'));
});
