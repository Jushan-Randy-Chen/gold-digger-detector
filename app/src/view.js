// Shared geometry. Everything in the pipeline works in "view pixels":
// the 1100 x 619 video area of the 1600 x 900 stage.
export const STAGE = { w: 1600, h: 900 };
export const VIEW = { w: 1100, h: 619 };
export const FOCAL = 990; // assumed focal length in view pixels

// Typical real-world height (m). Used to turn a box height into a distance.
export const PERSON = 1.7;

// Pinhole estimate: how far away is a box, and how far left/right, in metres.
export function boxToWorld(box, height = PERSON) {
  const z = (FOCAL * height) / Math.max(box.h, 1);
  const x = ((box.x + box.w / 2 - VIEW.w / 2) * z) / FOCAL;
  return { x, z };
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where the view lands inside a w x h box with object-fit: contain. */
export function fitRect(w, h) {
  const scale = Math.min(w / VIEW.w, h / VIEW.h);
  return { x: (w - VIEW.w * scale) / 2, y: (h - VIEW.h * scale) / 2, w: VIEW.w * scale, h: VIEW.h * scale };
}

/** Seconds since the last frame. Drawn scenes may slow down on a slow device; real video does not wait. */
export const frameStep = (ms, live) => Math.max(0, live ? ms : Math.min(100, ms)) / 1000;
