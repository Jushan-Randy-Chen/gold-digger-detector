// Object detection for your own footage. Runs in the browser with TensorFlow.js;
// frames never leave the machine. Libraries and weights load on first use.
import { VIEW, PERSON } from './view.js';

const TF = 'https://cdn.jsdelivr.net/npm/@tensorflow/';
const CORE = [TF + 'tfjs@4.22.0/dist/tf.min.js', 'sha384-vE8hbVJ4lezako5rlvE7bY0BVzWlFhZncPlckrqNwcUQpVtgbENTgZ8TBbnPjZre'];
const COCO = ['https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js', 'sha384-7qLdgfEQyO9ZQi9ArRHigK+IBto4XPk468jAqc+fnsXaZIcMAhQeLwzggRK7aESl'];
const WASM = TF + 'tfjs-backend-wasm@4.22.0/dist/';
const WASM_JS = [WASM + 'tf-backend-wasm.min.js', 'sha384-8zJmraBl5B7v26aoZux6x4HhlWKyW2wD1RVC4LUkQxHS99ATPEvmsTL6D44t0Acv'];
const SIMD = ['tfjs-backend-wasm-simd.wasm', 'sha384-K3GxiUF8sNsf8m8ZYuEKWXFARCxCn0erZqbTdbYOpxeDRf0k+CWFF5gZ3xbW4cez'];
const PLAIN = ['tfjs-backend-wasm.wasm', 'sha384-ZwWxXkngOvkV9/jOFE8ZwnuJTftuqBs9dPATM9/5t0SK6UNhYkhiCmKe98UmiVMj'];
const MODEL = 'https://storage.googleapis.com/tfjs-models/savedmodel/ssdlite_mobilenet_v2/model.json';

const script = ([src, integrity]) => new Promise((ok, fail) => {
  const s = document.createElement('script');
  Object.assign(s, { src, integrity, crossOrigin: 'anonymous', onload: ok });
  s.onerror = () => { s.remove(); fail(new Error(`Could not load ${src}`)); };
  document.head.append(s);
});

/** Rejects when `work` goes `ms` without calling alive(). A slow download is fine, a stalled one is not. */
function watch(ms, phase, work) {
  let timer;
  const fail = (e) => { throw Object.assign(e instanceof Error ? e : new Error(String(e)), { phase }); };
  const stall = new Promise((_, no) => {
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => no(new Error(`Tracker ${phase} stalled`)), ms); };
    alive();
    work = work(alive);
  });
  return Promise.race([work, stall]).catch(fail).finally(() => clearTimeout(timer));
}

const counted = (alive) => async (url, init) => {
  const r = await fetch(url, init);
  alive();
  if (!r.ok || !r.body) return r;
  return new Response(r.body.pipeThrough(new TransformStream({ transform(part, out) { alive(); out.enqueue(part); } })), r);
};

// WASM starts in about a second. WebGL can freeze a page for ten while it compiles shaders.
async function useWasm(tf, get) {
  await script(WASM_JS);
  tf.env().set('WASM_HAS_MULTITHREAD_SUPPORT', false); // threads need headers that static hosts do not send
  const [name, integrity] = await tf.env().getAsync('WASM_HAS_SIMD_SUPPORT') ? SIMD : PLAIN;
  const r = await get(WASM + name, { integrity });
  if (!r.ok) throw new Error('No WASM binary');
  const url = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'application/wasm' }));
  try {
    tf.wasm.setWasmPaths({ [SIMD[0]]: url, [PLAIN[0]]: url, 'tfjs-backend-wasm-threaded-simd.wasm': url });
    if (!await tf.setBackend('wasm')) throw new Error('WASM did not start');
  } finally { URL.revokeObjectURL(url); }
}

/** WASM first, WebGL if it is blocked, stalled or refused. Resolves to the backend name. */
export async function pickBackend(tf, wasm = useWasm, ms = 15000) {
  try {
    await watch(ms, 'download', async (alive) => { await wasm(tf, counted(alive)); });
    return 'wasm';
  } catch {
    if (!await tf.setBackend('webgl')) throw new Error('No usable backend');
    await tf.ready();
    return 'webgl';
  }
}

const SIDE = 300; // the model scales everything to this anyway, so do it before the pixels are copied
export function shrunk(net, input) {
  const c = input.getContext('2d', { willReadFrequently: true });
  return { async detect(source, ...options) {
    const kx = (source.videoWidth || source.width) / SIDE, ky = (source.videoHeight || source.height) / SIDE;
    c.drawImage(source, 0, 0, SIDE, SIDE);
    const found = await net.detect(input, ...options);
    return found.map((f) => ({ ...f, bbox: f.bbox.map((v, i) => v * (i % 2 ? ky : kx)) }));
  } };
}

let model, starting, onstart;
/** `notify` runs once downloads are done, and can return a promise to paint before the start.
 *  Errors carry a phase: 'download' or 'start'. */
export function loadDetector(notify, timeout = 30000) {
  onstart = notify;
  if (starting) notify?.();
  return model ??= (async () => {
    const weights = await watch(timeout, 'download', async (alive) => {
      if (!window.tf) await script(CORE);
      alive();
      if (!window.cocoSsd) await script(COCO);
      alive();
      return window.tf.io.browserHTTPRequest(MODEL, { fetchFunc: counted(alive) }).load();
    });
    const { tf, cocoSsd } = window;
    return watch(120000, 'start', async (alive) => {
      await pickBackend(tf);
      alive();
      starting = true;
      await onstart?.();
      const net = await cocoSsd.load({ base: 'lite_mobilenet_v2', modelUrl: tf.io.fromMemory(weights) });
      return shrunk(net, Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE }));
    });
  })().catch((e) => { model = undefined; throw e; }).finally(() => { starting = false; });
}

// Use the same letterbox transform for inference coordinates and playback.
export function videoRect(video) {
  const scale = Math.min(VIEW.w/video.videoWidth, VIEW.h/video.videoHeight);
  const w = video.videoWidth*scale, h = video.videoHeight*scale;
  return {x:(VIEW.w-w)/2, y:(VIEW.h-h)/2, w, h, scale};
}

// The model sometimes boxes a whole crowd as one person: at least twice as wide as tall.
// Sitting or arms out stays under that. A face close to the camera may not, but it fills the height.
export const isCrowd = (w, h, frameHeight) => w > 2 * h && h < 0.8 * frameHeight;

export async function detect(net, source) {
  // The clean playback canvas is already letterboxed in view coordinates.
  const {x,y,scale} = source.videoWidth ? videoRect(source) : {x:0,y:0,scale:1};
  const tall = source.videoHeight || source.height;
  const found = await net.detect(source, 24, 0.42);
  return found.filter(f => f.class === 'person' && !isCrowd(f.bbox[2],f.bbox[3],tall)).map(({bbox:[l,t,w,h]}) => ({
    box:{x:x+l*scale, y:y+t*scale, w:w*scale, h:h*scale},
    cls:'person', height:PERSON,
  }));
}
