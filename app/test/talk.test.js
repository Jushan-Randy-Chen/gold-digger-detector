import test from 'node:test';
import assert from 'node:assert/strict';
import { choreography, talkScore } from '../src/talk-timing.js';

test('demo blinks, opens its mouth and loops without losing counts', () => {
  assert.equal(choreography(1.05).blink,true);
  assert.equal(choreography(1.5).blink,false);
  assert.equal(choreography(.5).opening,1);
  assert.equal(choreography(20).moves,42);
  assert.equal(choreography(20).blinks,9);
  for (let i=1;i<=410;i++) {
    const now = choreography(i/10), before = choreography((i-1)/10);
    assert.ok(now.moves >= before.moves && now.blinks >= before.blinks);
  }
});

test('scripted timing builds to a peak, then drops for the payoff', () => {
  const arc = [0,5,14,18].map(t => talkScore(t));
  assert.deepEqual(arc.map(r => r.phase),[0,1,2,3]);
  assert.ok(arc[0].score < arc[1].score && arc[1].score < arc[2].score);
  assert.ok(arc[2].score > arc[3].score);
  assert.deepEqual(talkScore(0),talkScore(0,''));
});

test('typed jokes apply scoreBio deltas and clamp the result', () => {
  assert.equal(talkScore(0,'vesting cliff').score,58);
  assert.equal(talkScore(0,'split equity fairly').score,42);
  assert.equal(talkScore(14,'yacht '.repeat(20)).score,100);
  assert.equal(talkScore(18,'split the bill '.repeat(10)).score,0);
  assert.deepEqual(talkScore(3,'RSU').signals.map(r => r[1]),['MYTH','MEME','VIBES ONLY']);
});
