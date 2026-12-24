// The legacy clock helpers are kept for timing regression tests. Talk Scan uses liveScore.
import { scoreBio } from './bio-parody.js';

const blinkTimes = [1, 3, 6, 9, 12, 13, 14, 15, 18];

export function choreography(seconds) {
  const t = seconds % 20;
  const phase = t < 2 ? 0 : t < 12 ? 1 : t < 16 ? 2 : 3;
  const beats = Math.floor(seconds / 20);
  const blinks = beats * blinkTimes.length + blinkTimes.filter(at => t >= at).length;
  const blink = blinkTimes.some(at => t >= at && t < at + .17);
  const cycles = Math.min(t, 2) + Math.max(0, Math.min(t, 12) - 2) * 2 +
    Math.max(0, Math.min(t, 16) - 12) * 4 + Math.max(0, t - 16);
  return { phase, blinks, blink, moves: beats * 42 + Math.floor(cycles),
    opening: Math.sin(Math.PI * cycles) ** 2 };
}

export function talkScore(seconds, caption = '') {
  const { phase, blinks, moves } = choreography(seconds);
  const before = choreography(Math.max(0, seconds - 2));
  const blinkCount = blinks - before.blinks;
  const mouthCount = moves - before.moves;
  const copy = scoreBio(caption);
  const signals = [
    ['Vesting blinks', 'MYTH', blinkCount * 6],
    ['Pitch tempo', 'MEME', phase === 3 ? -8 : mouthCount * 3],
    ['Joke caption', 'VIBES ONLY', copy.score - copy.baseline],
  ];
  const score = Math.max(0, Math.min(100, signals.reduce((n, row) => n + row[2], 50)));
  return { signals, score, phase, verdict: score >= 80 ? 'UNICORN WEDDING' :
    score > 50 ? 'PRENUP IN BETA' : 'DUTCH BY DESIGN' };
}

// Count transitions over a rolling window. Missing landmarks contribute nothing.
export function liveScore(samples, time, caption = '') {
  const recent = samples.filter(s => time-s.time <= 2);
  const current = recent.at(-1);
  const blinks = current ? current.blinks-recent[0].blinks : 0;
  const moves = current ? current.moves-recent[0].moves : 0;
  const signals = [
    ['Vesting blinks', 'MYTH', blinks*6],
    ['Pitch tempo', 'MEME', moves*3],
    ['Pivot angle', 'VIBES ONLY', Math.round(Math.abs(current?.yaw ?? 0)*16)],
    ['Joke caption', 'VIBES ONLY', scoreBio(caption).score-50],
  ];
  const score = Math.max(0, Math.min(100, signals.reduce((n,row) => n+row[2],50)));
  const verdict = score >= 80 ? 'UNICORN WEDDING' : score > 50 ? 'PRENUP IN BETA' : 'DUTCH BY DESIGN';
  const cue = !current ? 'AWAITING FACE' : current.blink ? 'BLINK & VEST' :
    Math.abs(current.yaw) > .22 ? 'STARTUP PIVOT' : moves >= 3 ? 'TERM SHEET ALERT' :
    current.open ? 'PITCH IN PROGRESS' : 'RSUs PENDING';
  return {signals,score,verdict,cue};
}
