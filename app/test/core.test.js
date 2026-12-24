import test from 'node:test';
import assert from 'node:assert/strict';
import { Tracker, SteadyCount, iou, slope } from '../src/tracker.js';
import { RULES, Sides, TAGS, Tags, motionTag, toMotion, evaluate } from '../src/rules.js';
import { placeTags, drawExport, drawEndCard, radarResult, radarShareText } from '../src/hud.js';
import { Recorder, pickTypes, extension } from '../src/recorder.js';
import { DemoScene } from '../src/scene.js';
import { loadDetector, pickBackend, isCrowd, shrunk } from '../src/detector.js';
import { boxToWorld, fitRect, frameStep, FOCAL, VIEW, mulberry32 } from '../src/view.js';

const rule = (id) => RULES.find((r) => r.id === id);
const boxAt = (x, z, h = 1.7) => {
  const s = FOCAL / z;
  return { box: { x: VIEW.w / 2 + x * s - 0.25 * s, y: 240, w: 0.5 * s, h: h * s }, cls: 'person', height: h };
};

test('iou', () => {
  const a = { x: 0, y: 0, w: 10, h: 10 };
  assert.equal(iou(a, a), 1);
  assert.equal(iou(a, { x: 20, y: 0, w: 10, h: 10 }), 0);
});

test('box to world inverts the projection', () => {
  const { x, z } = boxToWorld(boxAt(2, 15).box);
  assert.ok(Math.abs(x - 2) < 1e-9 && Math.abs(z - 15) < 1e-9);
});

test('slope recovers a constant velocity', () => {
  const h = Array.from({ length: 20 }, (_, i) => ({ t: i / 15, z: 5 - 1.5 * (i / 15) }));
  assert.ok(Math.abs(slope(h, 'z', h.at(-1).t) + 1.5) < 1e-9);
});

test('two crossing targets keep their ids and velocities', () => {
  const tr = new Tracker();
  let t = 0, early;
  for (; t < 5; t += 1 / 15) {
    tr.update([boxAt(-2.5 + t, 14), boxAt(2.5 - t, 20)], t);
    if (!early && t > 1) early = tr.tracks.map((k) => [k.id, Math.round(k.z)]);
  }
  assert.deepEqual(tr.tracks.map((k) => [k.id, Math.round(k.z)]), early);
  const near = tr.tracks.find((k) => k.z < 17), far = tr.tracks.find((k) => k.z > 17);
  assert.ok(Math.abs(near.vx - 1) < 0.15);
  assert.ok(Math.abs(far.vx + 1) < 0.15);
});

test('rules see motion only', () => {
  const tr = new Tracker();
  for (let t = 0; t < 2; t += 1 / 15) tr.update([boxAt(0, 12)], t);
  const [m] = toMotion(tr.ready(2), 2);
  assert.deepEqual(Object.keys(m).sort(), ['id', 'nearest', 'sinceStop', 'speed', 'vx', 'vz', 'x', 'z']);
});

test('approach rule and hold time', () => {
  const s = new Sides(rule('approach')), m = (vz) => [{ id: 1, vz }];
  s.update(m(-1), 0);
  assert.equal(s.get(1).side, 'A');
  s.update(m(1), 1); s.update(m(1), 1.2);
  assert.equal(s.get(1).side, 'A', 'does not flip on a blip');
  s.update(m(1), 1.8);
  assert.equal(s.get(1).side, 'B');
});

test('a side does not switch inside the margin, however long it lasts', () => {
  const s = new Sides(rule('approach'));
  s.update([{ id: 1, vz: -1 }], 0);
  for (let t = 1; t < 6; t += 0.1) s.update([{ id: 1, vz: 0.15 }], t);
  assert.equal(s.get(1).side, 'A');
});

test('demo street: labels match the true motion for the clear-cut rules', () => {
  for (const id of ['approach', 'right']) {
    let ok = 0, total = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const sc = new DemoScene(seed), tr = new Tracker(), sides = new Sides(rule(id));
      for (let i = 0; i < 20 * 15; i++) {
        sc.step(1 / 15); tr.update(sc.detections(), sc.t);
        const r = tr.ready(sc.t); sides.update(toMotion(r, sc.t), sc.t);
        if (sc.t < 4) continue;
        for (const k of r) {
          const w = sc.walkers.reduce((a, b) => (Math.hypot(b.x - k.x, b.z - k.z) < Math.hypot(a.x - k.x, a.z - k.z) ? b : a));
          if ((w.go ?? 1) < 0.95) continue;
          total++; ok += (sides.get(k.id).side === 'A') === (id === 'approach' ? w.vz < 0 : w.vx > 0);
        }
      }
    }
    assert.ok(ok / total > 0.93, `${id}: ${(ok / total).toFixed(3)}`);
  }
});

test('every rule splits the demo street into two real groups', () => {
  for (const r of RULES) {
    let a = 0, n = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const sc = new DemoScene(seed), tr = new Tracker(), sides = new Sides(r);
      for (let i = 0; i < 20 * 15; i++) {
        sc.step(1 / 15); tr.update(sc.detections(), sc.t);
        const k = tr.ready(sc.t); sides.update(toMotion(k, sc.t), sc.t);
        if (sc.t > 4) for (const q of k) { n++; a += sides.get(q.id).side === 'A'; }
      }
    }
    assert.ok(a / n > 0.2 && a / n < 0.8, `${r.id}: ${(a / n).toFixed(2)}`);
  }
});

test('evaluate handles an empty street', () => {
  for (const r of RULES) assert.equal(evaluate(r, []).size, 0);
});

const motion = (over) => ({ id: 1, x: 0, z: 10, vx: 0, vz: 0, speed: 0.8, sinceStop: 9, nearest: 3, ...over });

test('tags follow motion', () => {
  for (const [over, text] of [
    [{ nearest: 1 }, 'Merger talks'], [{ speed: 0.1 }, 'Vesting'], [{ speed: 2, vz: 2 }, 'Late to the pitch'],
    [{ sinceStop: 0.5 }, 'Cleared the cliff'], [{ vz: 0.8 }, 'Exit strategy'], [{ vz: -0.8 }, 'Closing the round'],
    [{ vx: -0.8 }, 'Pivoting'], [{ nearest: Infinity }, 'Solo founder'], [{}, 'Burning runway'],
  ]) assert.equal(motionTag(motion(over)), text);
  assert.equal(new Set(TAGS.map((t) => t.text)).size, TAGS.length);
});

test('a tag survives noise around its threshold', () => {
  const tags = new Tags();
  for (let i = 0; i < 90; i++) {
    tags.update([motion({ vz: 0.45 - 0.15 * (i % 2) })], i / 15);
    assert.equal(tags.get(1), 'Exit strategy');
  }
});

test('a new tag needs to last, and gone targets are dropped', () => {
  const tags = new Tags();
  tags.update([motion({ vz: 0.8 })], 0);
  tags.update([motion({ speed: 0 })], 1); tags.update([motion({ speed: 0 })], 1.3);
  assert.equal(tags.get(1), 'Exit strategy');
  tags.update([motion({ vz: 0.8 })], 1.4); tags.update([motion({ speed: 0 })], 1.7);
  assert.equal(tags.get(1), 'Exit strategy', 'a blip restarts the wait');
  tags.update([motion({ speed: 0 })], 2.4);
  assert.equal(tags.get(1), 'Vesting');
  tags.update([], 3);
  assert.equal(tags.map.size, 0);
});

test('demo street: tags vary but do not flicker', () => {
  const seen = new Set();
  let changes = 0, seconds = 0;
  for (let scene = 0; scene < 3; scene++) {
    const sc = new DemoScene(42, scene), tr = new Tracker(), tags = new Tags(), last = new Map();
    for (let i = 0; i < 30 * 15; i++) {
      sc.step(1 / 15); tr.update(sc.detections(), sc.t);
      const m = toMotion(tr.ready(sc.t), sc.t);
      tags.update(m, sc.t);
      for (const { id } of m) {
        const text = tags.get(id);
        seen.add(text); seconds += 1 / 15;
        if (last.has(id) && last.get(id) !== text) changes++;
        last.set(id, text);
      }
    }
  }
  assert.ok(seen.size >= 6, [...seen].join());
  assert.ok(seconds / changes > 1.5, `one change per ${(seconds / changes).toFixed(2)} s`);
});

test('crowded tags never overlap, stay in frame and keep their spot', () => {
  const rng = mulberry32(5), slots = new Map(), opts = { width: VIEW.w, top: 60, bottom: VIEW.h - 60, slots };
  for (let i = 0; i < 200; i++) {
    const list = Array.from({ length: 14 }, (_, id) => ({ id, w: 200, h: 40,
      box: { x: rng() * 1000, y: rng() * 400, w: 80, h: 200 } }));
    const out = placeTags(list, { ...opts, limit: 4 });
    assert.ok(out.length && out.length <= 4);
    for (const a of out) {
      assert.ok(a.x >= 0 && a.x + a.w <= VIEW.w && a.y >= 60 && a.y + a.h <= VIEW.h - 60);
      for (const b of out) {
        assert.ok(a === b || a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
      }
    }
    assert.deepEqual(placeTags(list, { ...opts, limit: 4 }).map((p) => p.id).sort(), out.map((p) => p.id).sort());
  }
});

test('recorder prefers H.264 MP4, then WebM', () => {
  assert.match(pickTypes(() => true)[0], /^video\/mp4;codecs=avc1/);
  assert.equal(pickTypes((t) => !t.includes('avc1'))[0], 'video/webm;codecs=vp9');
  assert.deepEqual(pickTypes(() => false), []);
  assert.equal(extension('video/mp4;codecs=avc1.640028'), 'mp4');
  assert.equal(extension('video/webm;codecs=vp9'), 'webm');
});

test('a tag keeps its spot after the thing that pushed it there is gone', () => {
  const slots = new Map(), opts = { width: VIEW.w, top: 0, bottom: VIEW.h, limit: 4, slots };
  const me = { id: 2, w: 100, h: 30, box: { x: 300, y: 200, w: 80, h: 200 } };
  const above = { id: 1, w: 100, h: 30, box: { x: 300, y: 160, w: 80, h: 200 } };
  const spot = (list) => placeTags(list, opts).find((p) => p.id === 2).slot;
  assert.equal(spot([above, me]), 'below');
  assert.equal(spot([me]), 'below');
  slots.clear();
  assert.equal(spot([me]), 'above');
});

test('every exported frame says Parody / Simulated', () => {
  const drawn = [];
  const c = new Proxy({ globalAlpha: 1 }, {
    get: (o, k) => k === 'fillText' ? (text, x, y) => drawn.push({ text, x, y, alpha: o.globalAlpha })
      : k === 'measureText' ? (text) => ({ width: text.length * 18 })
      : k.startsWith('create') ? () => ({ addColorStop() {} }) : k in o ? o[k] : () => {},
  });
  globalThis.Path2D = class {};
  globalThis.document = { createElement: () => ({ getContext: () => c }) };
  const label = () => drawn.splice(0).filter((d) => d.text === 'Parody / Simulated' && d.alpha === 1 &&
    d.x >= 0 && d.x < 1300 && d.y > 0 && d.y < 900).length;
  drawExport(c, { width: 1600, height: 900 }, '88 / 100', 'Champagne-Funded');
  assert.equal(label(), 1);
  drawEndCard(c, '88 / 100', 'Champagne-Funded');
  assert.equal(label(), 1);
  delete globalThis.Path2D; delete globalThis.document;
});

test('dating jokes stay off live video', () => {
  const jokes = /date|table|champagne/i;
  for (let n = 0; n < 9; n++) {
    assert.doesNotMatch(radarResult('live', n).join(), jokes);
    if (n) assert.match(radarResult('demo', n)[1], jokes);
  }
  assert.match(radarShareText(...radarResult('live', 2)), /\(Parody\)$/);
});

test('expanded view: the picture is centred between side bars', () => {
  const r = fitRect(844, 390);
  assert.ok(Math.abs(r.w - 693) < 1 && Math.abs(r.x - 75.5) < 1 && r.y === 0);
  assert.equal(fitRect(1100, 619).x, 0);
});

test('slow detection: walkers stay tracked and visible through a miss', () => {
  const tr = new Tracker(), ids = new Set();
  for (let i = 0; i < 30; i++) {
    const t = i * 0.7, all = [boxAt(-6 + 0.4 * t, 14), boxAt(6 - 0.4 * t, 24)];
    tr.update(i % 6 === 5 ? all.slice(1) : all, t);
    if (i < 4) continue;
    for (const later of [0.05, 0.4, 0.69]) {
      const seen = tr.tracks.filter((k) => k.confirmed && tr.fresh(k, t + later));
      assert.equal(seen.length, 2, `at ${(t + later).toFixed(2)} s`);
      for (const k of seen) ids.add(k.id);
    }
  }
  assert.equal(ids.size, 2);
});

test('slow detection: someone who arrives and is missed once is still picked up', () => {
  const tr = new Tracker();
  for (let i = 0; i < 6; i++) tr.update([], i * 0.7);
  tr.update([boxAt(0, 14)], 4.2); tr.update([], 4.9); tr.update([boxAt(0.5, 14)], 5.6);
  assert.equal(tr.tracks.filter((k) => k.confirmed).length, 1);
});

test('normal speed: brief false detections never become people, even after a hiccup', () => {
  const tr = new Tracker();
  for (let i = 0, t = 0; i < 300; i++) {
    t += i % 50 === 49 ? 1 : 1 / 15;
    tr.update(i % 20 < 3 ? [boxAt(0, 14)] : [], t);
    assert.equal(tr.tracks.filter((k) => k.confirmed).length, 0);
    if (i % 20 === 8) assert.equal(tr.tracks.length, 0, 'dropped within 0.25 s or so');
  }
});

test('a stalled tracker download can be retried and is reported as a download', async () => {
  let requests = 0;
  globalThis.window = {};
  globalThis.document = { createElement: () => ({}), head: { append: () => requests++ } };
  await assert.rejects(loadDetector(null, 10), { phase: 'download' });
  await assert.rejects(loadDetector(null, 10), { phase: 'download' });
  assert.equal(requests, 2);
  delete globalThis.window; delete globalThis.document;
});

test('a tracker that downloads but cannot start does not blame the connection', async () => {
  const order = [];
  const tf = { setBackend: async (n) => { order.push(n); return true; }, ready: async () => {},
    io: { browserHTTPRequest: () => ({ load: async () => { order.push('weights'); } }), fromMemory: () => {} } };
  globalThis.window = { tf, cocoSsd: { load: async () => { order.push('start'); throw new Error('no'); } } };
  globalThis.document = { createElement: () => ({}), head: { append: (s) => s.onerror() } };
  await assert.rejects(loadDetector(async () => { order.push('notice'); }), { phase: 'start' });
  assert.deepEqual(order, ['weights', 'webgl', 'notice', 'start']);
  delete globalThis.window; delete globalThis.document;
  assert.match(radarResult('offline', 0)[1], /connection/);
  assert.doesNotMatch(radarResult('failed', 0)[1], /connection/);
});

test('WASM is tried first, WebGL only when it fails or stalls', async () => {
  const run = async (wasm, webgl = true) => {
    const order = [], tf = { setBackend: async (n) => { order.push(n); return webgl; }, ready: async () => {} };
    const name = await pickBackend(tf, async () => { order.push('wasm'); await wasm(); }, 20);
    return [name, ...order];
  };
  assert.deepEqual(await run(async () => {}), ['wasm', 'wasm']);
  assert.deepEqual(await run(async () => { throw new Error('blocked'); }), ['webgl', 'wasm', 'webgl']);
  assert.deepEqual(await run(() => new Promise(() => {})), ['webgl', 'wasm', 'webgl']);
  await assert.rejects(run(async () => { throw new Error('blocked'); }, false));
});

test('boxes from the shrunken input come back in source pixels', async () => {
  const input = { getContext: () => ({ drawImage() {} }) };
  const net = shrunk({ detect: async (c) => [{ class: 'person', bbox: [30, 150, 60, 75], from: c }] }, input);
  const [f] = await net.detect({ videoWidth: 1200, videoHeight: 600 });
  assert.deepEqual(f.bbox, [120, 300, 240, 150]);
  assert.equal(f.from, input);
});

test('one box around a crowd is dropped, wide poses are kept', () => {
  assert.ok(isCrowd(982, 241, 720), 'street crowd');
  assert.ok(isCrowd(432, 193, 1080), 'portrait crowd');
  assert.ok(isCrowd(1800, 820, 1080), 'full-width crowd');
  assert.ok(!isCrowd(180, 170, 720), 'arms out');
  assert.ok(!isCrowd(200, 150, 720), 'sitting');
  assert.ok(!isCrowd(1280, 700, 720), 'close to the camera');
});

test('video time follows the real clock, drawn scenes may slow down', () => {
  assert.equal(frameStep(400, true), 0.4);
  assert.equal(frameStep(400), 0.1);
  assert.equal(frameStep(-5, true), 0);
});

test('a jump back in the video never empties the street or reads as speed', () => {
  for (const jump of [0.6, 3]) {
    const tr = new Tracker(), tags = new Tags();
    let t = 0, tag;
    const feed = (x) => {
      tr.update([boxAt(x, 14)], t);
      tags.update(toMotion(tr.ready(t), t), t, tr.tracks.map((k) => k.id));
    };
    for (; t < 3; t += 0.15) feed(0);
    assert.equal(tag = tags.get(1), 'Vesting');
    tr.rewind(t);
    for (let i = 0; i < 20; i++, t += 0.15) {
      feed(-jump);
      const seen = tr.tracks.filter((k) => k.confirmed && tr.fresh(k, t));
      assert.ok(seen.length, `${jump} m jump: nobody at ${t.toFixed(2)} s`);
      if (jump < 1) assert.equal(tags.get(1), tag, 'same person, same tag');
      for (const m of toMotion(tr.ready(t), t)) assert.ok(m.speed < 0.6, `${m.speed} m/s`);
    }
  }
});

test('brackets survive short misses and move less than the raw boxes', () => {
  const rng = mulberry32(3), tr = new Tracker();
  let raw = 0, drawn = 0, last, lastRaw;
  for (let i = 0; i < 120; i++) {
    const t = i * 0.15, d = boxAt(0, 14);
    d.box.x += (rng() - 0.5) * 20; d.box.y += (rng() - 0.5) * 20;
    tr.update(i > 10 && i % 9 < 4 ? [] : [d], t);
    if (i <= 10) { last = null; continue; }
    const [k] = tr.tracks.filter((q) => q.confirmed && tr.fresh(q, t + 0.14));
    assert.ok(k, 'visible through a 0.6 s gap');
    const b = tr.predict(k, t);
    if (last && i % 9 > 4) {
      drawn += Math.hypot(b.x - last.x, b.y - last.y);
      raw += Math.hypot(d.box.x - lastRaw.x, d.box.y - lastRaw.y);
    }
    last = b; lastRaw = { ...d.box };
  }
  assert.ok(drawn < raw * 0.8, `${(drawn / raw).toFixed(2)}`);
});

test('the headline count ignores noise but follows real change', () => {
  const c = new SteadyCount(), rng = mulberry32(9);
  let changes = 0, last;
  for (let t = 0; t < 20; t += 1 / 30) {
    const n = c.update(10 + Math.floor(rng() * 5) - 2, t);
    if (last !== undefined && n !== last) changes++;
    last = n;
  }
  assert.ok(changes <= 4, `${changes} changes`);
  for (let t = 20; t < 23; t += 1 / 30) last = c.update(3, t);
  assert.equal(last, 3);
  const first = new SteadyCount();
  for (let t = 0; t < 0.8; t += 0.1) first.update(0, t);
  assert.equal(first.update(2, 0.8), 2, 'first people show at once');
  for (let t = 23; t < 23.6; t += 1 / 30) last = c.update(0, t);
  assert.equal(last, 3, 'a short gap is not an empty street');
});

test('portrait video: tags sit in the side bars, off the people', () => {
  const area = { x: 376, y: 0, w: 348, h: 619 };
  const list = Array.from({ length: 5 }, (_, id) => ({ id, w: 250, h: 40, box: { x: 390 + id * 60, y: 300, w: 30, h: 90 } }));
  const out = placeTags(list, { width: VIEW.w, top: 60, bottom: 560, limit: 4, area });
  assert.equal(out.length, 4);
  for (const t of out) {
    assert.ok(t.x >= 0 && t.x + t.w <= VIEW.w && (t.x + t.w <= area.x || t.x >= area.x + area.w));
    const { box } = list[t.id], middle = box.x + box.w / 2 - VIEW.w / 2;
    if (Math.abs(middle) > 50) assert.equal(t.x < area.x, middle < 0, 'on the nearer side');
  }
});

// A MediaRecorder that only reports back when the test says so.
function fakeRecorder(t) {
  const made = [], events = [];
  class FakeRecorder {
    static isTypeSupported() { return true; }
    constructor(stream, { mimeType }) { Object.assign(this, { mimeType, state: 'inactive' }); made.push(this); }
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; }
    data() { this.ondataavailable({ data: new Blob(['x']) }); }
  }
  globalThis.MediaRecorder = FakeRecorder;
  globalThis.document = { createElement: () => ({ click: () => events.push('download') }) };
  const real = globalThis.setTimeout;
  globalThis.setTimeout = () => 0;
  t.after(() => { delete globalThis.MediaRecorder; delete globalThis.document; globalThis.setTimeout = real; });
  const on = (name) => () => events.push(name);
  const rec = new Recorder({ captureStream: () => ({ getTracks: () => [] }) }, { onsaved: on('saved'), onerror: on('error'), onempty: on('empty') });
  return { rec, made, events };
}

test('stopping before any data is not an encoder failure', (t) => {
  const { rec, made, events } = fakeRecorder(t);
  for (let i = 0; i < 10; i++) { rec.start(); rec.stop(); made.at(-1).onstop(); }
  assert.ok(made.every((m) => m.mimeType === made[0].mimeType), 'H.264 stays first choice');
  assert.deepEqual(new Set(events), new Set(['empty']));
  rec.start(); rec.stop(); made.at(-1).onerror();
  rec.start();
  assert.equal(made.at(-1).mimeType, made[0].mimeType);
});

test('an old recorder saves its clip but does not report over a new one', (t) => {
  const { rec, made, events } = fakeRecorder(t);
  rec.start(); rec.stop(); rec.start();
  made[0].onstop();
  assert.deepEqual(events, []);
  assert.ok(rec.active);
  rec.stop(); rec.start();
  made[1].data(); made[1].onstop();
  assert.deepEqual(events, ['download']);
  made[2].data(); rec.stop(); made[2].onstop();
  assert.deepEqual(events, ['download', 'download', 'saved']);
  assert.ok(!rec.active);
});

test('a real encoder failure moves on to the next type', (t) => {
  const { rec, made, events } = fakeRecorder(t);
  rec.start(); made[0].onerror(); made[0].onstop();
  assert.deepEqual(events, ['error']);
  assert.ok(!rec.active);
  rec.start();
  assert.notEqual(made[1].mimeType, made[0].mimeType);
});
