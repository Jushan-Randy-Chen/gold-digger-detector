import test from 'node:test';
import assert from 'node:assert/strict';
import { profiles, surpriseBios, scoreBio, verdictFor, bioShareText } from '../src/bio-parody.js';

test('empty, neutral and partial words stay Dutch-Treat Neutral', () => {
  for (const text of ['', '  ', 'I collect sea glass', 'designerly sugarcane librarians']) {
    const result = scoreBio(text);
    assert.equal(result.baseline, 50);
    assert.equal(result.score, 50);
    assert.equal(result.verdict, 'Dutch-Treat Neutral');
    assert.deepEqual(result.topLines, []);
    assert.deepEqual(result.signals, []);
  }
});

test('mock profiles span luxury, grounded and mixed, with three contributing lines each', () => {
  const results = profiles.map(({ bio }) => scoreBio(bio));
  assert.deepEqual(results.map(r => r.score), [88, 22, 52]);
  for (const r of results) assert.equal(r.topLines.length, 3);
});

test('luxury text and emoji variants count and repeats aggregate', () => {
  const { signals, score } = scoreBio('Passenger Princess YACHT yacht #softlife bottle service treat me right 💎🥂🛥️💸🛍️✈️🍾👜');
  assert.equal(score, 98);
  assert.deepEqual(signals.find(s => s.id === 'yacht').matches, ['YACHT', 'yacht']);
  assert.equal(signals.find(s => s.id === 'emoji').matches.length, 8);
});

test('grounded phrases subtract, including typographic apostrophes', () => {
  assert.equal(scoreBio('Split the bill • Dutch treat • meal prep • coffee walk • farmer’s market').score, 18);
  assert.equal(scoreBio("farmer's market").score, scoreBio('farmer’s market').score);
});

test('hashtag density applies once per line with three or more hashtags', () => {
  assert.equal(scoreBio('#r #b\n#c #d').score, 50);
  assert.equal(scoreBio('#r #b #c #d').score, 54);
  assert.equal(scoreBio('#r #b #c\n#a #b #c').score, 58);
});

test('both extremes clamp the score while keeping raw deltas', () => {
  assert.equal(scoreBio('private jet '.repeat(9)).score, 100);
  assert.equal(scoreBio('potluck '.repeat(11)).score, 0);
  assert.equal(scoreBio('potluck '.repeat(11)).topLines[0].delta, -55);
});

test('rank exact original lines by absolute net contribution, breaking ties in source order', () => {
  const lines = ['  Yacht 💎', 'book club', 'split the BILL & hiking', 'private jet + thrift', 'ROLEX', 'library'];
  const { topLines } = scoreBio(lines.join('\r\n'));
  assert.deepEqual(topLines.map(({ line, delta }) => [line, delta]), [[lines[2], -13], [lines[0], 7], [lines[4], 7]]);
  assert.deepEqual(topLines[0].reasons, ['split the bill', 'hiking']);
});

test('all signal weights are explained, signed and reconcile to the score', () => {
  const all = profiles.map(p => p.bio).join('\n') + '\n#coffee #cat #road';
  const { signals, score } = scoreBio(all);
  for (const s of signals) assert.ok(s.id && s.label && s.delta && s.matches.length);
  assert.equal(signals.reduce((n, s) => n + s.delta, 50), score);
});

test('the same text gives the same result after other calls', () => {
  const bio = profiles[1].bio;
  const result = scoreBio(bio);
  scoreBio(profiles[0].bio);
  assert.deepEqual(result, scoreBio(bio));
});

test('SV punchlines explain repeated acronyms and punctuation variants', () => {
  const result = scoreBio('Series A fiancée, #VestingCliff, equity-split, RSU and RSUs, prenup');
  assert.equal(result.score, 87);
  assert.deepEqual(result.signals.map(s => s.delta), [10, 8, 6, 10, 3]);
  assert.equal(scoreBio('Series A fiancee').score, 60);
  assert.equal(scoreBio('pursuit vs RSUsquared').score, 50);
});

test('startup date jokes and grounded cues offset transparently', () => {
  assert.equal(scoreBio('stock options, founder wife, unicorn wedding, cap table, liquidity event, soft cliff, board seat').score, 95);
  assert.equal(scoreBio('Dutch treat, split equity fairly, ramen profitable dating').score, 27);
});

test('verdict tiers change exactly at their boundaries', () => {
  const tiers = [
    [0, 14, 'Brought Exact Change'], [15, 29, 'Splits the Check'], [30, 44, 'Ramen Profitable'],
    [45, 55, 'Dutch-Treat Neutral'], [56, 74, 'Seed-Stage Soft Life'], [75, 89, 'Champagne-Funded'],
    [90, 100, 'Post-Money Soulmate'],
  ];
  for (const [low, high, title] of tiers) {
    for (let score = low; score <= high; score++) assert.equal(verdictFor(score).verdict, title);
    assert.ok(verdictFor(low).subtitle);
  }
  assert.equal(new Set(tiers.map(([low]) => verdictFor(low).subtitle)).size, tiers.length);
});

test('profile scores keep their verdicts', () => {
  assert.deepEqual(profiles.map(p => scoreBio(p.bio).verdict), ['Champagne-Funded', 'Splits the Check', 'Dutch-Treat Neutral']);
});

test('newer tech-dating cues score in both directions', () => {
  const cues = {
    'term sheet': 6, 'exit strategy': 7, 'angel investor': 6, 'GPU rich': 8, 'founder mode': 4,
    'tasting menu': 5, 'bridge round': 5, acquihire: 7, 'GPU-poor': -6, 'free tier': -7, 'open-source': -5,
    'touch grass': -4, 'go halves': -8, 'shared spreadsheet': -4, 'public transit': -5, leftovers: -4,
  };
  for (const [text, delta] of Object.entries(cues)) {
    const { score, signals } = scoreBio(`I like ${text}.`);
    assert.equal(score, 50 + delta, text);
    assert.equal(signals.length, 1, text);
  }
  assert.equal(scoreBio('open sources, enriched GPU, midterm sheets').score, 50);
});

test('surprise bios are unique, fit in a link and reach every tier', () => {
  assert.equal(new Set(surpriseBios).size, 12);
  for (const bio of surpriseBios) assert.ok(bio.length <= 500);
  assert.equal(new Set(surpriseBios.map(bio => scoreBio(bio).verdict)).size, 7);
});

test('share text has the score and stays short at every score', () => {
  assert.equal(bioShareText(scoreBio(profiles[0].bio)), '88/100. Champagne-Funded. My bio just raised a Series B. (Parody)');
  for (let score = 0; score <= 100; score++) {
    const text = bioShareText({ score, ...verdictFor(score) });
    assert.ok(text.startsWith(`${score}/100. `) && text.endsWith('(Parody)') && text.length < 200);
  }
});

test('nationality alone scores nothing; only the paying idioms count', () => {
  for (const text of ['Dutch', 'I am Dutch', 'Half Dutch, half Korean', 'Speaks Dutch and French', 'Dutch oven owner',
    'The Dutch go cycling', '#dutch #dutchlife', 'Dutch treats from the bakery']) {
    assert.equal(scoreBio(text).score, 50, text);
  }
  for (const text of ['Dutch treat', 'dutch-treat', 'go Dutch', 'Goes Dutch', 'going Dutch', 'we went Dutch', '#GoDutch']) {
    assert.equal(scoreBio(text).score, 44, text);
  }
});

test('gendered pairs get identical points and labels', () => {
  for (const group of [
    ['Series A fiancée', 'Series A fiancé', 'Series A fiance', 'series a fiancee', 'Series A fiance\u0301e', 'Series A fiance\u0301'],
    ['founder wife', 'founder husband', 'founder spouse', 'founder’s wife', 'founder’s husband'],
    ['passenger princess', 'passenger prince'],
  ]) {
    const [first, ...rest] = group.map(text => scoreBio(text).signals.map(({ label, delta }) => ({ label, delta })));
    assert.equal(first.length, 1);
    rest.forEach((signals, i) => assert.deepEqual(signals, first, group[i + 1]));
  }
});

test('ordinary word forms score like the base phrase', () => {
  const forms = {
    56: ['yachts', 'yacht’s', '_yacht_', '#yachtlife', '#MyYachtLife', '“Yacht”', 'yacht\u2014always', 'term sheets', 'stock option', 'cap tables'],
    57: ['Rolexes', 'exit strategies'], 60: ['private jets', '#privatejetlife', 'private\u2011jet'], 53: ['brunches', 'pre-nup', '#SundayBrunch'],
    54: ['espresso martinis', 'Cash App', 'CashApp', 'cash-app'], 55: ['RSUs', 'designer bags', 'designer handbag', '#softlife', 'treats me right'],
    40: ['split the bill', 'splits the bill', 'splitting the bill', 'Splitting bills', 'splits the check', '#splitthebill'],
    43: ["farmer's market", 'farmer’s market', "farmers' market", 'farmers’ markets', 'farmers market'],
    47: ['splitting Ubers', 'split an Uber', 'book clubs'], 45: ['coffee walks', 'potlucks', 'open-sourced'],
    42: ['going halves', 'splitting equity fairly'], 46: ['meal prepping', 'thrifting', 'touching grass'],
  };
  for (const [score, texts] of Object.entries(forms)) {
    for (const text of texts) {
      assert.equal(scoreBio(text).score, Number(score), text);
      assert.equal(scoreBio(text).signals.length, 1, text);
    }
  }
});

test('lookalike words do not score', () => {
  for (const text of ['UX designer', 'I am a product designer', 'fashion designers', 'éyacht', 'yachté', 'yacht\u0331', 'yachtsman', 'superyacht',
    '#pursuit', '#sugarcane', '#sugarfree', 'no added sugars', 'first classes on Monday', 'software libraries', 'split ends', 'split the atom',
    'cash application', 'cash appreciated', 'farmer marketing', 'thrifty', 'leftoverse', 'splitter', 'brunchless', 'grass', 'yachtlife', 'price hikes']) {
    assert.equal(scoreBio(text).score, 50, text);
  }
});

test('results keep the typed line even when it needs Unicode normalizing', () => {
  const line = 'Series A fiance\u0301e';
  assert.equal(scoreBio(line).topLines[0].line, line);
});
