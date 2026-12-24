import { VIEW, boxToWorld } from './view.js';

const CONFIRM_HITS = 4;
const MAX_LOST = 0.9;      // seconds a target survives without a detection, longer on slow devices
const FIT_WINDOW = 1.6;    // seconds of history used to fit velocity
const HISTORY = 8;         // seconds of positions kept

export function iou(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  const inter = w * h;
  return inter / (a.w * a.h + b.w * b.h - inter);
}

// Least-squares slope of history[key] over the last FIT_WINDOW seconds.
export function slope(history, key, now, window = FIT_WINDOW) {
  let n = 0, st = 0, sv = 0, stt = 0, stv = 0;
  for (let i = history.length - 1; i >= 0 && now - history[i].t <= window; i--) {
    const t = history[i].t - now, v = history[i][key];
    n++; st += t; sv += v; stt += t * t; stv += t * v;
  }
  const d = n * stt - st * st;
  return n < 3 || d < 1e-9 ? 0 : (n * stv - st * sv) / d;
}

// A box cut off by the frame has the wrong height, so its distance is wrong too.
const isCut = (b) => b.x < 3 || b.y < 3 || b.x + b.w > VIEW.w - 3 || b.y + b.h > VIEW.h - 3;

export class Tracker {
  constructor() { this.gaps = Array(5).fill(1 / 15); this.reset(); }

  reset() { this.tracks = []; this.nextId = 1; this.last = null; }

  /** Typical seconds between detections. The median ignores a single hiccup. */
  get interval() { return Math.min(1, [...this.gaps].sort((a, b) => a - b)[2]); }

  /** Seen recently enough to draw. Detectors miss people in crowds, so a short gap must not blink. */
  fresh(tr, now) { return now - tr.seen <= Math.max(MAX_LOST, 2.1 * this.interval); }

  /** The video jumped. Keep everyone on screen, but forget motion measured before the jump. */
  rewind(now) {
    for (const t of this.tracks) {
      Object.assign(t, { vel: { x: 0, y: 0, h: 0 }, history: [], born: now, speed: 0, vx: 0, vz: 0, still: 0, lastStop: -Infinity });
    }
  }

  /** detections: [{ box:{x,y,w,h}, cls, height }], now: seconds */
  update(detections, now) {
    if (now > this.last && this.last !== null) this.gaps = [...this.gaps.slice(1), now - this.last];
    this.last = now;
    const pairs = [], every = this.interval, reach = 0.6 + 0.5 * Math.max(0, every - 0.25);
    for (const tr of this.tracks) {
      const p = this.predict(tr, now);
      detections.forEach((d, i) => {
        if (d.cls !== tr.cls) return;
        const dx = (p.x + p.w / 2 - d.box.x - d.box.w / 2) / p.h;
        const dy = (p.y + p.h - d.box.y - d.box.h) / p.h;
        const size = Math.abs(Math.log(d.box.h / p.h));
        const cost = 1 - iou(p, d.box) + Math.hypot(dx, dy) + size;
        if (Math.hypot(dx, dy) < reach && size < 0.5) pairs.push({ tr, i, cost });
      });
    }
    pairs.sort((a, b) => a.cost - b.cost);
    const usedT = new Set(), usedD = new Set();
    for (const { tr, i } of pairs) {
      if (usedT.has(tr) || usedD.has(i)) continue;
      usedT.add(tr); usedD.add(i);
      this.#feed(tr, detections[i], now);
    }
    detections.forEach((d, i) => {
      if (usedD.has(i)) return;
      const tr = {
        id: 0, cls: d.cls, box: { ...d.box }, vel: { x: 0, y: 0, h: 0 }, hits: 0,
        born: now, seen: now, confirmed: false, history: [],
        x: 0, z: 0, vx: 0, vz: 0, speed: 0, lastStop: -Infinity, still: 0,
      };
      this.tracks.push(tr);
      this.#feed(tr, d, now);
    });
    this.tracks = this.tracks.filter(
      (t) => now - t.seen < (t.confirmed ? Math.max(MAX_LOST, 2.5 * every) : Math.max(0.25, 1.5 * every)));
    return this.tracks;
  }

  predict(tr, now) {
    const dt = Math.min(now - tr.seen, Math.max(0.5, 1.2 * this.interval)), b = tr.box, v = tr.vel;
    const h = Math.max(4, b.h + v.h * dt), w = b.w * (h / b.h);
    const cx = b.x + b.w / 2 + v.x * dt, foot = b.y + b.h + v.y * dt;
    return { x: cx - w / 2, y: foot - h, w, h };
  }

  #feed(tr, d, now) {
    const dt = now - tr.seen, o = tr.box, b = d.box, p = this.predict(tr, now);
    let box = { ...b };
    if (dt > 0 && tr.hits > 0) {
      const k = Math.min(1, Math.max(0.35, dt / 0.7)), mix = (a, c) => a + (c - a) * k;
      tr.vel.x = mix(tr.vel.x, (b.x + b.w / 2 - o.x - o.w / 2) / dt);
      tr.vel.y = mix(tr.vel.y, (b.y + b.h - o.y - o.h) / dt);
      tr.vel.h = mix(tr.vel.h, (b.h - o.h) / dt);
      // Move only part of the way to each detection: raw boxes jitter from frame to frame.
      const a = Math.min(1, Math.max(0.5, dt / 0.7)), ease = (from, to) => from + (to - from) * a;
      box = { x: ease(p.x, b.x), y: ease(p.y, b.y), w: ease(p.w, b.w), h: ease(p.h, b.h) };
    }
    tr.box = box;
    tr.seen = now;
    tr.hits++;
    if (!tr.confirmed && tr.hits >= (this.interval > 0.3 ? 2 : CONFIRM_HITS)) {
      tr.confirmed = true;
      tr.id = this.nextId++;
    }
    if (isCut(b) && tr.history.length) return; // keep the last good estimate
    const raw = boxToWorld(b, d.height), k = tr.history.length ? 0.4 : 1;
    tr.x += (raw.x - tr.x) * k;
    tr.z += (raw.z - tr.z) * k;
    tr.history.push({ t: now, x: tr.x, z: tr.z });
    while (now - tr.history[0].t > HISTORY) tr.history.shift();
    tr.vx = slope(tr.history, 'x', now);
    tr.vz = slope(tr.history, 'z', now);
    tr.speed = Math.hypot(tr.vx, tr.vz);
    tr.still = tr.speed < 0.35 && now - tr.born > 1.2 ? tr.still + dt : 0;
    if (tr.still > 0.4) tr.lastStop = now;
  }

  /** Confirmed targets with enough history to say something about motion. */
  ready(now) {
    return this.tracks.filter((t) => t.confirmed && now - t.born > 1.4);
  }
}

/** Headline count: the recent median, and a new number has to last before it shows. */
export class SteadyCount {
  constructor(hold = 1) { this.hold = hold; this.seen = []; this.shown = 0; this.since = null; }

  update(n, now) {
    this.seen.push([now, n]);
    while (now - this.seen[0][0] > this.hold) this.seen.shift();
    const want = this.seen.map((s) => s[1]).sort((a, b) => a - b)[this.seen.length >> 1];
    if (!this.shown) this.shown = n;
    else if (want === this.shown) this.since = null;
    else if (this.since === null) this.since = now;
    else if (now - this.since >= this.hold) { this.shown = want; this.since = null; }
    return this.shown;
  }
}
