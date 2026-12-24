// A rule only ever receives MOTION: position, velocity, speed, stops.
// No pixels, no crops, no class names. By design a rule cannot sort people by
// how they look, only by what they do. Please keep it that way in forks.
//
// value(m, ctx) returns a number: above 0 is side A, below 0 is side B.
// `margin` is how far past zero a target must go before it may switch sides.

export const RULES = [
  {
    id: 'approach', a: 'Moving toward you', b: 'Moving away', margin: 0.2,
    value: (m) => -m.vz,
  },
  {
    id: 'fast', a: 'Faster than the crowd', b: 'Slower than the crowd', margin: 0.15,
    value: (m, c) => m.speed - c.medianSpeed,
  },
  {
    id: 'right', a: 'Drifting right', b: 'Drifting left', margin: 0.1,
    value: (m) => m.vx,
  },
  {
    id: 'near', a: 'Nearest half', b: 'Farthest half', margin: 1,
    value: (m, c) => c.medianZ - m.z,
  },
  {
    id: 'stopped', a: 'Stopped in the last 6 s', b: 'Never stopped', margin: 0,
    value: (m) => (m.sinceStop < 6 ? 1 : -1),
  },
  {
    id: 'alone', a: 'Nobody within 2 m', b: 'Next to someone', margin: 0.25,
    value: (m) => m.nearest - 2,
  },
];

const median = (list) => {
  if (!list.length) return 0;
  const s = [...list].sort((a, b) => a - b), i = s.length >> 1;
  return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2;
};

/** Strip tracks down to the only fields a rule is allowed to see. */
export function toMotion(tracks, now) {
  return tracks.map((t) => {
    let nearest = Infinity;
    for (const o of tracks) {
      if (o !== t) nearest = Math.min(nearest, Math.hypot(o.x - t.x, o.z - t.z));
    }
    return { id: t.id, x: t.x, z: t.z, vx: t.vx, vz: t.vz, speed: t.speed,
      sinceStop: now - t.lastStop, nearest };
  });
}

export function evaluate(rule, motions) {
  const ctx = {
    medianSpeed: median(motions.map((m) => m.speed)),
    medianZ: median(motions.map((m) => m.z)),
  };
  return new Map(motions.map((m) => [m.id, rule.value(m, ctx)]));
}

/** Holds a side for each target; a switch must persist so colors do not flicker. */
export class Sides {
  constructor(rule) { this.rule = rule; this.map = new Map(); }

  update(motions, now) {
    for (const [id, value] of evaluate(this.rule, motions)) {
      const want = value > 0 ? 'A' : 'B', s = this.map.get(id);
      if (!s) { this.map.set(id, { side: want, since: null }); continue; }
      if (want === s.side || Math.abs(value) < this.rule.margin) s.since = null;
      else if (s.since === null) s.since = now;
      else if (now - s.since > 0.5) { s.side = want; s.since = null; }
    }
  }

  get(id) { return this.map.get(id); }
}

// Radar tags, first match wins. They describe the walk, never the walker.
// `on` puts a tag up; the looser `keep` lets it stay.
export const TAGS = [
  { text: 'Merger talks', on: (m) => m.nearest < 1.3, keep: (m) => m.nearest < 1.7 },
  { text: 'Vesting', on: (m) => m.speed < 0.22, keep: (m) => m.speed < 0.35 },
  { text: 'Late to the pitch', on: (m) => m.speed > 1.25, keep: (m) => m.speed > 1.05 },
  { text: 'Cleared the cliff', on: (m) => m.sinceStop < 0.8, keep: (m) => m.sinceStop < 1.6 },
  { text: 'Exit strategy', on: (m) => m.vz > 0.4, keep: (m) => m.vz > 0.25 },
  { text: 'Closing the round', on: (m) => m.vz < -0.4, keep: (m) => m.vz < -0.25 },
  { text: 'Pivoting', on: (m) => Math.abs(m.vx) > 0.4, keep: (m) => Math.abs(m.vx) > 0.25 },
  { text: 'Solo founder', on: (m) => m.nearest > 4, keep: (m) => m.nearest > 3.3 },
  { text: 'Burning runway', on: () => true, keep: () => true },
];

export function motionTag(motion, current) {
  return TAGS.find((t) => (t.text === current ? t.keep : t.on)(motion)).text;
}

/** Holds a tag for each target; a new one must be wanted for `hold` seconds. */
export class Tags {
  constructor(hold = 0.6) { this.hold = hold; this.map = new Map(); }

  /** `present`: ids still tracked. They keep their tag while their motion is being measured. */
  update(motions, now, present = []) {
    const ids = new Set([...present, ...motions.map((m) => m.id)]);
    for (const id of this.map.keys()) if (!ids.has(id)) this.map.delete(id);
    for (const m of motions) {
      const t = this.map.get(m.id), want = motionTag(m, t?.text);
      if (!t) this.map.set(m.id, { text: want, next: null, since: 0 });
      else if (want === t.text) t.next = null;
      else if (want !== t.next) { t.next = want; t.since = now; }
      else if (now - t.since >= this.hold) { t.text = want; t.next = null; }
    }
  }

  get(id) { return this.map.get(id)?.text; }
}
