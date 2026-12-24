// Runtime and weights only. All frame processing stays local.
export async function loadMesh(isCurrent) {
  const cdn = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const {FilesetResolver, FaceLandmarker} = await import(cdn + '/vision_bundle.mjs');
  if (!isCurrent()) return;
  const resolver = await FilesetResolver.forVisionTasks(cdn + '/wasm');
  if (!isCurrent()) return;
  const detector = await FaceLandmarker.createFromOptions(resolver, {
    baseOptions: {modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'},
    runningMode:'VIDEO', numFaces:1,
  });
  return {detector, edges: FaceLandmarker.FACE_LANDMARKS_TESSELATION};
}

// Give the model the bare picture. Side bars shrink the face until it cannot be found.
// rect is where that picture sits on the stage, so the points come back in stage pixels.
export function faceInFrame(detector, source, {x,y,w,h}, timestamp) {
  const face = detector.detectForVideo(source,timestamp).faceLandmarks[0];
  return face?.length >= 478 ? face.map(p => ({x:x+p.x*w,y:y+p.y*h})) : null;
}

// MediaPipe requires increasing milliseconds, independent of playback and seeks.
export function meshTimestamp(last, now) {
  return Math.max(last + 1, Math.floor(now));
}

// A seek or lost face breaks the transition between samples, not the clip.
export function releaseMetrics(previous) {
  return {...previous, blink:undefined, open:undefined, segment:(previous?.segment ?? 0)+1};
}

// Pixel coordinates, so aspect ratios survive non-square video and letterboxing.
export function faceMetrics(points, previous = {}) {
  const distance = (a,b) => Math.hypot(points[a].x-points[b].x, points[a].y-points[b].y);
  const eye = (a,b,c,d,l,r) => (distance(a,b)+distance(c,d))/(2*Math.max(1,distance(l,r)));
  const aspect = (eye(160,144,158,153,33,133)+eye(385,380,387,373,362,263))/2;
  // Follow open eyes and resting lips quickly, drift slowly during closure or speech.
  // Bound the references so one poor landmark cannot pin the state.
  const eyeReference = Math.min(.42, Math.max(.18, aspect, (previous.eyeReference ?? 0)*.995));
  const blink = aspect < eyeReference * (previous.blink ? .82 : .65);
  const opening = Math.min(1, 2*distance(13,14)/Math.max(1,distance(61,291)));
  const lipReference = Math.min(.16, opening, (previous.lipReference ?? .16) + .001);
  const open = opening > lipReference + (previous.open ? .055 : .13);
  // Relative nose offset along the cheek axis, not a calibrated angle.
  const left = points[234], right = points[454], nose = points[1];
  const dx = right.x-left.x, dy = right.y-left.y;
  const offset = ((nose.x-left.x)*dx+(nose.y-left.y)*dy)/Math.max(1,dx*dx+dy*dy);
  const yaw = Math.max(-1,Math.min(1,2*offset-1));
  return {blink, open, opening, yaw, segment:previous.segment ?? 0, eyeReference, lipReference,
    blinks:(previous.blinks ?? 0)+Number(blink && previous.blink === false),
    moves:(previous.moves ?? 0)+Number(open && previous.open === false)};
}
