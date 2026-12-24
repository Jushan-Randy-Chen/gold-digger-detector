import test from 'node:test';
import assert from 'node:assert/strict';
import { profiles, scoreBio } from '../src/bio-parody.js';
import { OneEuroFilter } from '../src/one-euro.js';

test('empty, neutral and partial words stay Dutch-Treat Neutral', () => {
  for (const text of ['', '  ', 'I collect sea glass', 'designerly sugarcane libraries']) {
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
  assert.equal(scoreBio('Split the bill • Dutch • meal prep • coffee walk • farmer’s market').score, 18);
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

test('all signal weights are explained, signed, tagged and reconcile to the score', () => {
  const all = profiles.map(p => p.bio).join('\n') + '\n#coffee #cat #road';
  const { signals, score } = scoreBio(all);
  for (const s of signals) {
    assert.ok(s.id && s.label && s.delta && s.matches.length);
    assert.match(s.scienceTag, /^SCIENCE: (MYTH|MEME|VIBES ONLY)$/);
  }
  assert.equal(signals.reduce((n, s) => n + s.delta, 50), score);
});

test('deterministic text-only result ignores unrelated inputs and prior calls', () => {
  const bio = profiles[1].bio;
  const result = scoreBio(bio);
  scoreBio(profiles[0].bio);
  assert.deepEqual(result, scoreBio(bio, { photo: true, gaze: 0.89, faceLandmarks: [1, 2] }));
});

test('One Euro filter damps jitter, follows a step, and resets for a new source', () => {
  const f = new OneEuroFilter();
  assert.equal(f.filter(0.5, 0), 0.5);
  const jitter = f.filter(0.51, 1 / 60);
  assert.ok(jitter > 0.5 && jitter < 0.505);
  let value = f.filter(1, 1 / 60);
  assert.ok(value > jitter && value < 1);
  for (let i = 2; i <= 60; i++) value = f.filter(1, i / 60);
  assert.ok(value > 0.99 && value <= 1);
  f.reset();
  assert.equal(f.filter(-1, 0), -1);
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
