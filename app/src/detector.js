// Object detection for your own footage. Runs in the browser with TensorFlow.js;
// frames never leave the machine. Libraries and weights load on first use.
import { VIEW, HEIGHTS } from './view.js';

const LIBS = [
  'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js',
  'https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js',
];

const script = (src) => new Promise((ok, fail) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ok;
  s.onerror = () => { s.remove(); fail(new Error(`Could not load ${src}`)); };
  document.head.append(s);
});

let model;
export function loadDetector() {
  model ??= (async () => {
    if (!window.cocoSsd) for (const src of LIBS) await script(src);
    return window.cocoSsd.load({ base: 'lite_mobilenet_v2' });
  })().catch((e) => { model = undefined; throw e; });
  return model;
}

// Use the same letterbox transform for inference coordinates and playback.
export function videoRect(video) {
  const scale = Math.min(VIEW.w/video.videoWidth, VIEW.h/video.videoHeight);
  const w = video.videoWidth*scale, h = video.videoHeight*scale;
  return {x:(VIEW.w-w)/2, y:(VIEW.h-h)/2, w, h, scale};
}

export async function detect(net, source) {
  // The clean playback canvas is already letterboxed in view coordinates.
  const {x,y,scale} = source.videoWidth ? videoRect(source) : {x:0,y:0,scale:1};
  const found = await net.detect(source, 24, 0.42);
  return found.filter(f => f.class === 'person').map(({bbox:[l,t,w,h]}) => ({
    box:{x:x+l*scale, y:y+t*scale, w:w*scale, h:h*scale},
    cls:'person', height:HEIGHTS.person,
  }));
}
