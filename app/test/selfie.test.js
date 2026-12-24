import test from 'node:test';
import assert from 'node:assert/strict';
import { initSelfie } from '../src/selfie.js';
import { encodeBio } from '../src/share.js';
import { profiles } from '../src/bio-parody.js';

// Just enough DOM for initSelfie: every selector is one remembered element.
class Element {
  children = []; textContent = ''; value = ''; attributes = {}; found = {}; draws = [];
  querySelector(name) { return this.found[name] ??= new Element(); }
  append(...items) { this.children.push(...items); }
  after() {}
  setAttribute(name, value) { this.attributes[name] = value; }
  play() { return Promise.resolve(); }
  getContext() {
    return this.context ??= new Proxy({}, { get: (known, name) => name in known ? known[name] : (...args) => {
      if (name === 'drawImage') { this.draws.push(args[0]); this.crop = args; }
      return { width: 10, addColorStop() {} };
    }, set: (known, name, value) => { known[name] = value; return true; } });
  }
}

function setup(t, { hash = '', online = true, face = true, load } = {}) {
  const listeners = {}, videos = [];
  const globals = {
    document: { createElement: tag => {
      const element = new Element();
      if (tag === 'video') videos.push(element);
      return element;
    } },
    Path2D: class {},
    location: { hash, pathname: '/app/', search: '?seed=1' },
    history: { replaceState: (_, __, url) => { globals.location.hash = ''; globals.replaced = url; } },
    addEventListener: (name, run) => { listeners[name] = run; },
    navigator: { onLine: online, mediaDevices: { getUserMedia: async () => globals.stream } },
    stream: null,
  };
  for (const name of ['document', 'Path2D', 'location', 'history', 'addEventListener', 'navigator', 'createImageBitmap']) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: globals[name] });
    t.after(() => old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name]);
  }
  const track = { stopped: false, stop() { this.stopped = true; } };
  globals.stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const root = new Element();
  const model = { face, seen: [], closed: 0, loads: 0, close() { model.closed++; }, detectForVideo(source, time) {
    if (model.broken) throw new Error('lost');
    model.seen.push({ source, time });
    return { faceLandmarks: (typeof model.face === 'function' ? model.face(source) : model.face) ? [Array.from({ length: 478 }, () => ({ x: .5, y: .25, z: 0 }))] : [] };
  } };
  load ??= async () => ({ detector: model, edges: [{ start: 0, end: 477 }] });
  const mode = initSelfie(root, () => {}, alive => { model.loads++; return load(alive, model); });
  const finish = () => { for (let i = 0; i < 80 && get('.sf-note').textContent.startsWith('Looking'); i++) mode.tick(0, null); };
  const settle = () => new Promise(setImmediate);
  globalThis.createImageBitmap = async file => ({ close() {}, ...file });
  async function open(width, height) {
    get('.sf-main').ondrop({ preventDefault() {}, dataTransfer: { files: [{ width, height }] } });
    await settle();
  }
  // Coordinates of the mesh drawn by one tick, without the small dots and callouts.
  function drawn() {
    const pen = get('.sf-stage').getContext('2d'), points = [];
    pen.moveTo = pen.lineTo = (x, y) => points.push([x, y]);
    mode.tick(0, null);
    return points;
  }
  const get = name => root.querySelector(name);
  return { model, finish, settle, open, drawn, globals, listeners, track, mode, get, video: videos[0], note: () => get('.sf-note').textContent,
    type: text => { get('textarea').value = text; get('textarea').oninput(); } };
}

test('a valid link loads its bio and editing removes it from the address', t => {
  const app = setup(t, { hash: encodeBio('yacht') });
  assert.equal(app.get('textarea').value, 'yacht');
  assert.equal(app.note(), '');
  assert.notEqual(app.globals.location.hash, '');
  app.type('potluck');
  assert.equal(app.globals.location.hash, '');
  assert.equal(app.globals.replaced, '/app/?seed=1');
  assert.equal(app.mode.shareHash(), encodeBio('potluck'));
});

test('surprise bios and profile cards also remove a stale link', t => {
  const app = setup(t, { hash: encodeBio('yacht') });
  app.get('.sf-surprise').onclick();
  assert.equal(app.globals.location.hash, '');
  app.globals.location.hash = encodeBio('yacht');
  app.get('.sf-cards').children[1].onclick();
  assert.equal(app.globals.location.hash, '');
  assert.equal(app.get('textarea').value, profiles[1].bio);
});

test('a malformed link says so until the bio is edited or a good link opens', t => {
  const app = setup(t, { hash: '#bio=%%%' });
  assert.match(app.note(), /link is broken/);
  assert.equal(app.get('textarea').value, profiles[0].bio);
  app.type('yacht');
  assert.equal(app.note(), '');
  app.globals.location.hash = '#bio=';
  app.listeners.hashchange();
  assert.match(app.note(), /link is broken/);
  app.globals.location.hash = encodeBio('brunch');
  app.listeners.hashchange();
  assert.equal(app.note(), '');
  assert.equal(app.get('textarea').value, 'brunch');
});

test('cancelling cues are not called normal', t => {
  const app = setup(t);
  app.type('yacht, go Dutch');
  assert.match(app.get('.sf-lines').textContent, /broke even/);
  app.type('sea glass');
  assert.match(app.get('.sf-lines').textContent, /suspiciously normal/);
});

test('losing the camera returns to the still picture', async t => {
  const app = setup(t);
  await app.get('.webcam').onclick();
  assert.equal(app.get('.webcam span').textContent, 'Stop camera');
  app.track.onended();
  assert.equal(app.get('.webcam span').textContent, 'Use webcam');
  assert.equal(app.video.srcObject, null);
  assert.match(app.note(), /disconnected/);
});

test('an old camera ending does not stop the new one', async t => {
  const app = setup(t);
  await app.get('.webcam').onclick();
  const ended = app.track.onended;
  await app.get('.webcam').onclick();
  await app.get('.webcam').onclick();
  ended();
  assert.equal(app.get('.webcam span').textContent, 'Stop camera');
});

test('stop releases the camera', async t => {
  const app = setup(t);
  await app.get('.webcam').onclick();
  app.mode.stop();
  assert.equal(app.track.stopped, true);
});

test('offline blocks the first model load but not a loaded one', async t => {
  const app = setup(t, { online: false });
  await app.get('.webcam').onclick();
  assert.match(app.note(), /needs a connection/);
  app.globals.navigator.onLine = true;
  await app.get('.webcam').onclick();
  app.mode.stop();
  app.globals.navigator.onLine = false;
  await app.get('.webcam').onclick();
  assert.equal(app.get('.webcam span').textContent, 'Stop camera');
});

test('a photo is scaled down once and its bitmap released', async t => {
  const app = setup(t);
  let closed = 0;
  const bitmap = { width: 8000, height: 6000, close: () => closed++ };
  globalThis.createImageBitmap = async () => bitmap;
  app.get('.sf-main').ondrop({ preventDefault() {}, dataTransfer: { files: [{}] } });
  await new Promise(setImmediate);
  assert.equal(closed, 1);
  app.mode.tick(0, null);
  const frame = app.get('.sf-stage').draws.at(-1);
  assert.notEqual(frame.draws.at(-1), bitmap);
  assert.deepEqual([frame.draws.at(-1).width, frame.draws.at(-1).height], [867, 650]);
  assert.equal(app.get('.source').textContent, 'Local photo');
});

test('built-in portraits never load the face model', t => {
  const app = setup(t);
  assert.ok(app.drawn().length > 900);
  app.get('.sf-cards').children[2].onclick();
  app.drawn();
  assert.equal(app.model.loads, 0);
});

test('a photo gets the mesh of the face found in it, without its side bars', async t => {
  const app = setup(t);
  await app.open(1000, 1300);
  assert.deepEqual(app.drawn(), [[550, 162.5], [550, 162.5]]);
  const { source } = app.model.seen[0];
  assert.deepEqual([source.width, source.height], [500, 650]);
  const looks = app.model.seen.length;
  app.drawn();
  assert.equal(app.model.seen.length, looks);
  assert.equal(app.note(), '');
  assert.equal(app.get('strong').textContent, '88 / 100');
  await app.open(2200, 650);
  assert.deepEqual(app.drawn()[0], [550, 243.75]);
  const times = app.model.seen.map(s => s.time);
  assert.ok(times.every((time, i) => !i || time > times[i - 1]));
});

test('a portrait webcam is searched without its side bars', async t => {
  const app = setup(t);
  await app.get('.webcam').onclick();
  Object.assign(app.video, { readyState: 4, videoWidth: 720, videoHeight: 1280, currentTime: 1 });
  assert.deepEqual(app.drawn()[0], [550, 162.5]);
  assert.equal(app.model.seen[0].source, app.video);
  app.model.face = false;
  app.video.currentTime = 2;
  assert.deepEqual(app.drawn(), []);
});

test('a photo without a face says so and draws no mesh', async t => {
  const app = setup(t, { face: false });
  await app.open(800, 600);
  assert.deepEqual(app.drawn(), []);
  app.finish();
  assert.deepEqual(app.drawn(), []);
  assert.match(app.note(), /No face found/);
  assert.equal(app.get('strong').textContent, '88 / 100');
  app.get('.sf-cards').children[0].onclick();
  assert.equal(app.note(), '');
  assert.ok(app.drawn().length > 900);
});

test('a photo shows no mesh while the model loads or when it fails', async t => {
  let fail;
  const app = setup(t, { load: () => new Promise((_, reject) => { fail = reject; }) });
  await app.open(800, 600);
  assert.deepEqual(app.drawn(), []);
  assert.match(app.note(), /Looking for a face/);
  fail(new Error('blocked'));
  await app.settle();
  assert.deepEqual(app.drawn(), []);
  assert.match(app.note(), /unavailable/);
});

test('a model error on a photo leaves the plain photo', async t => {
  const app = setup(t);
  app.model.broken = true;
  await app.open(800, 600);
  assert.deepEqual(app.drawn(), []);
  assert.match(app.note(), /unavailable/);
});

test('an offline photo says why it has no mesh and starts no download', async t => {
  const app = setup(t, { online: false });
  await app.open(800, 600);
  assert.deepEqual(app.drawn(), []);
  assert.match(app.note(), /connection/);
  assert.equal(app.model.loads, 0);
});

test('switching sources during a load shares it and never marks the wrong picture', async t => {
  let ready;
  const app = setup(t, { load: (_, detector) => new Promise(resolve => { ready = () => resolve({ detector, edges: [{ start: 0, end: 477 }] }); }) });
  await app.open(800, 600);
  await app.open(1000, 1300);
  app.get('.webcam').onclick();
  app.get('.sf-cards').children[1].onclick();
  assert.equal(app.model.loads, 1);
  ready();
  await app.settle();
  assert.ok(app.drawn().length > 900);
  assert.equal(app.model.seen.length, 0);
  assert.equal(app.note(), '');
  assert.equal(app.get('.webcam span').textContent, 'Use webcam');
  assert.equal(app.video.srcObject, null);
});

test('a photo keeps its mesh after the webcam is used, and is still searched if that came first', async t => {
  let ready;
  const app = setup(t, { load: (_, detector) => new Promise(resolve => { ready = () => resolve({ detector, edges: [{ start: 0, end: 477 }] }); }) });
  await app.open(1000, 1300);
  const camera = app.get('.webcam').onclick();
  ready();
  await camera;
  app.mode.tick(0, null);
  assert.equal(app.model.seen.length, 0);
  app.track.onended();
  assert.match(app.note(), /disconnected. Back to your photo/);
  assert.equal(app.drawn().length, 2);
  await app.get('.webcam').onclick();
  await app.get('.webcam').onclick();
  assert.equal(app.drawn().length, 2);
});

test('a load that times out is released when it finally arrives, and can be retried', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const ready = [];
  const app = setup(t, { load: (alive, detector) => new Promise(resolve => ready.push(() => resolve({ detector, edges: [], alive: alive() }))) });
  await app.open(800, 600);
  t.mock.timers.tick(45000);
  await app.settle();
  assert.match(app.note(), /unavailable/);
  ready[0]();
  await app.settle();
  assert.equal(app.model.closed, 1);
  await app.open(800, 600);
  assert.equal(app.model.loads, 2);
  ready[1]();
  await app.settle();
  app.drawn();
  assert.equal(app.model.closed, 1);
  assert.equal(app.note(), '');
});

test('a small face is found in a closer crop and drawn in the right place', async t => {
  const app = setup(t, { face: source => source.width < 400 });
  await app.open(1100, 650);
  app.mode.tick(0, null);
  assert.equal(app.model.seen.length, 1);
  assert.match(app.note(), /Looking/);
  app.finish();
  assert.equal(app.note(), '');
  // The first closer crop is nearest the middle: side 357.5, centred on (550, 325) within half a step.
  const [x, y] = app.drawn()[0];
  assert.ok(Math.abs(x - 550) < 90 && Math.abs(y - (325 - 357.5 / 4)) < 90, `${x}, ${y}`);
  const { source } = app.model.seen.at(-1), [, left, top, side] = source.crop;
  assert.ok(Math.abs(x - (left + side / 2)) < 1e-6 && Math.abs(y - (top + side / 4)) < 1e-6);
});

test('a new picture or the webcam abandons an unfinished search', async t => {
  const app = setup(t, { face: false });
  await app.open(800, 600);
  app.mode.tick(0, null);
  app.mode.tick(0, null);
  await app.open(1000, 1300);
  app.mode.tick(0, null);
  assert.deepEqual([app.model.seen.at(-1).source.width, app.model.seen.at(-1).source.height], [500, 650]);
  await app.get('.webcam').onclick();
  const looks = app.model.seen.length;
  app.mode.tick(0, null);
  assert.equal(app.model.seen.length, looks);
  app.model.face = true;
  app.mode.stop();
  assert.equal(app.drawn().length, 2);
  assert.equal(app.note(), '');
});
