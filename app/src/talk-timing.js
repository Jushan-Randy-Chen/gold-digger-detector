// One clock drives the demo: talkShow and demoPops are pure functions of time. Video uses liveScore.
import { scoreBio } from './bio-parody.js';

export const LOOP = 20;
// Mid-line at the peak, eyes open, points on screen.
export const POSTER = 12.35;
const blinkTimes = [1, 3, 6, 9, 10.5, 11.5, 12.5, 13.2, 16];

export function linePoints(text) {
  return scoreBio(text).signals.map(({label,delta}) => ({label:label.toLowerCase(),delta}));
}
export const popText = ({label,delta}) => (delta < 0 ? '−' : '+') + Math.abs(delta) + ' ' + label;

// A line shows from at to end. Its points land at hit, on the keyword.
// The clip's end card starts at 17.5 s, so the punchline lands well before it.
export const script = [
  [0, 3, 1.2, 'Our first date has a vesting cliff.'],
  [3.3, 6.3, 4.4, 'Is the prenup on the cap table?'],
  [6.6, 9.8, 8, 'No flowers. Just stock options and a board seat.'],
  [10, 13.6, 11.3, 'You’re not my soulmate. You’re my liquidity event!'],
  [14.3, 18.5, 15.3, 'Anyway, can we split the bill?'],
].map(([at,end,hit,text]) => ({at,end,hit,text,points:linePoints(text)}));

export function choreography(seconds) {
  const t = seconds % 20;
  const phase = t < 2 ? 0 : t < 10 ? 1 : t < 14 ? 2 : 3;
  const beats = Math.floor(seconds / 20);
  const blinks = beats * blinkTimes.length + blinkTimes.filter(at => t >= at).length;
  const blinkAge = t - (blinkTimes.findLast(at => t >= at) ?? -1);
  const blink = blinkAge < .17;
  const cycles = Math.min(t, 2) + Math.max(0, Math.min(t, 10) - 2) * 2 +
    Math.max(0, Math.min(t, 14) - 10) * 4 + Math.max(0, t - 14);
  return { phase, blinks, blink, lid: blink ? Math.min(1, 1.6 * Math.sin(Math.PI * blinkAge / .17)) : 0, moves: beats * 40 + Math.floor(cycles),
    opening: Math.sin(Math.PI * cycles) ** 2 };
}

// Rendering asks for the same few captions every frame.
const bonuses = new Map();
function bonus(caption) {
  if (!bonuses.has(caption)) {
    if (bonuses.size > 50) bonuses.clear();
    const {score,baseline} = scoreBio(caption);
    bonuses.set(caption,score-baseline);
  }
  return bonuses.get(caption);
}
function total(points) {
  const score = Math.max(0,Math.min(100,50+points));
  return {score,verdict:score >= 80 ? 'UNICORN WEDDING' : score > 50 ? 'PRENUP IN BETA' : 'DUTCH BY DESIGN'};
}

export function talkScore(seconds, caption = '') {
  const {phase,blinks,moves} = choreography(seconds);
  const before = choreography(Math.max(0,seconds-2));
  const pitch = phase === 3 ? -8 : (moves-before.moves)*3;
  return {phase,...total((blinks-before.blinks)*6+pitch+bonus(caption))};
}

export function talkShow(seconds) {
  const t = seconds % LOOP, state = choreography(seconds);
  const line = script.find(l => t >= l.at && t < l.end)?.text ?? '';
  const landed = script.findLast(l => t >= l.hit)?.text;
  return {...state, ...talkScore(t,landed), t, line, opening:line ? state.opening : 0};
}

export const POP = 1.7;
export function demoPops(seconds, lines = true) {
  const t = seconds % LOOP, pops = [];
  if (lines) for (const {hit,points} of script) {
    points.forEach((point,slot) => pops.push({...point,slot,side:1,age:t-hit}));
  }
  blinkTimes.forEach((at,i) => pops.push({label:'vesting blink',delta:6,slot:i%2,side:-1,age:t-at}));
  return pops.filter(({age}) => age >= 0 && age < POP);
}

export const showHistory = Array.from({length:LOOP*10},(_,i) => ({time:i/10,score:talkShow(i/10).score}));

// Only added matches pop. Deleting a phrase stays quiet.
export function newPoints(before, after) {
  return after.map(({label,delta}) => ({label,delta:delta-(before.find(p => p.label === label)?.delta ?? 0),total:delta}))
    .filter(p => p.delta && Math.sign(p.delta) === Math.sign(p.total)).map(({label,delta}) => ({label,delta}));
}

// Landmarks wobble by a few hundredths even on a photo.
const STILL_YAW = .08;
// The widest turn inside one unbroken stretch of tracking. Holding any angle earns nothing.
function headTurn(samples) {
  const spans = new Map();
  for (const {yaw,segment} of samples) {
    const [low,high] = spans.get(segment) ?? [yaw,yaw];
    spans.set(segment,[Math.min(low,yaw),Math.max(high,yaw)]);
  }
  return Math.max(0,...Array.from(spans.values(),([low,high]) => high-low-STILL_YAW));
}

// Count movement over a rolling window. Missing landmarks contribute nothing.
export function liveScore(samples, time, caption = '', banked = 0) {
  const recent = samples.filter(s => time-s.time <= 2), first = recent[0], last = recent.at(-1);
  const blinks = last ? last.blinks-first.blinks : 0, moves = last ? last.moves-first.moves : 0;
  return total(blinks*6+moves*3+Math.round(headTurn(recent)*16)+(caption ? bonus(caption) : banked));
}

// Subtitles have no word times, so a line lands where its last scoring phrase ends in the text.
function landing(at, end, text) {
  const ends = scoreBio(text).signals.flatMap(({matches}) => matches.map(match => text.lastIndexOf(match)+match.length));
  return at+(end-at)*(Math.max(0,...ends)/text.length || 1);
}
export function cueLines(cues, duration = Infinity) {
  const landed = [];
  const lines = cues.filter(cue => cue.at < duration).map(({at,end,lines},i) => {
    // Rolling captions repeat the previous line while the next one appears. Score it once.
    const before = cues[i-1], rolling = before && at-before.end < .1;
    const fresh = lines.filter(line => !(rolling && before.lines.includes(line))).join(' ');
    const points = linePoints(fresh), hit = Math.min(landing(at,end,fresh || ' '),duration-.1);
    return {at,end,text:lines.join(' '),points,hit,sum:points.reduce((n,p) => n+p.delta,0)};
  });
  for (const line of lines.toSorted((a,b) => a.hit-b.hit)) {
    for (const point of line.points) {
      const taken = landed.filter(p => p.hit > line.hit-POP).map(p => p.slot);
      const slot = [0,1,2,3].find(i => !taken.includes(i));
      if (slot !== undefined) landed.push({...point,slot,side:1,hit:line.hit});
    }
  }
  return {lines,scoring:lines.filter(l => l.sum).sort((a,b) => a.hit-b.hit),landed};
}
// How spoken points last: gains add up line by line, and each line counts for 20 seconds.
// A line that loses points wipes the gains before it, so a punchline drops the score at once.
// It depends only on the video time, so seeking, looping and pausing always give the same score.
export function cueShow({lines,scoring,landed}, time) {
  let banked = 0;
  for (const {hit,sum} of scoring) if (hit <= time && time-hit <= LOOP) banked = sum < 0 && banked > 0 ? sum : banked+sum;
  return {line:lines.findLast(l => time >= l.at && time < l.end)?.text ?? '',banked,
    pops:landed.map(p => ({...p,age:time-p.hit})).filter(p => p.age >= 0 && p.age < POP)};
}
