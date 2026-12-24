import { loadMesh, meshTimestamp, faceInFrame } from './face-mesh.js';
import { scoreBio, bioShareText, profiles, surpriseBios } from './bio-parody.js';
import { BIO_MAX, encodeBio, decodeBio } from './share.js';
import { resultBar, drawExport } from './hud.js';

const gold = '#f6c445';
const W = 1100, H = 650, tau = 2 * Math.PI;
function surface() {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  return canvas;
}
function circle(c, x, y, radius, color, stroke = 0) {
  c.beginPath();
  c.arc(x, y, radius, 0, tau);
  if (stroke) {
    c.strokeStyle = color;
    c.lineWidth = stroke;
    c.stroke();
  } else {
    c.fillStyle = color;
    c.fill();
  }
}
function gradient(c, x, y, endX, endY, ...colors) {
  const g = c.createLinearGradient(x, y, endX, endY);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function portrait(index) {
  const canvas = surface(), c = canvas.getContext('2d');
  const [halo, hair, shadow, shine, skin, blush, shade, dress, iris] = [
    ['#ba508d','#552051','#220f36','#fe92b4','#ffd0a0','#e48472','#a83f57','#431d56','#8b4560'],
    ['#298b83','#a94a2a','#4a1c29','#ffb053','#ffe5be','#efaf86','#bd664d','#006861','#41745e'],
    ['#784cd6','#302444','#160d23','#8b76cc','#d99066','#a5574b','#682940','#a14274','#84512d'],
  ][index];
  const path = (d, color, width = 0) => {
    const p = new Path2D(d);
    if (width) {
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke(p);
    } else {
      c.fillStyle = color;
      c.fill(p);
    }
  };
  const both = draw => {
    for (const side of [1, -1]) {
      c.save();
      c.scale(side, 1);
      draw();
      c.restore();
    }
  };
  const glow = c.createRadialGradient(550, 340, 110, 550, 315, 610);
  glow.addColorStop(0, halo);
  glow.addColorStop(.62, '#1c213d');
  glow.addColorStop(1, '#090f1b');
  c.fillStyle = glow;
  c.fillRect(0, 0, W, H);
  c.translate(550, 0);
  c.lineCap = 'round';
  if (index === 1) {
    circle(c, -95, 97, 90, shadow);
    circle(c, -91, 96, 84, hair);
    path('M-165 105 Q-156 8 -61 22 Q-139 26 -165 105', shine);
  }
  both(() => {
    if (index === 2) {
      for (let i = 0; i < 12; i++) {
        const x = 130 + 76 * Math.sin(i / 4), y = 140 + 35 * i;
        circle(c, x, y, 85, shadow);
        circle(c, x - 6, y, 78, hair);
      }
    }
    path('M-5 54 C185 18 227 213 213 331 Q210 448 273 516 L161 601 L-5 611Z', shadow);
    path('M0 57 C207 39 198 252 199 347 Q206 458 227 478 Q172 419 173 345 L0 362Z', hair);
  });
  path('M-69 389 L-70 480 C-72 537 -294 491 -324 655 H324 C294 491 72 537 70 480 L69 389Z',
    gradient(c, -90, 425, 0, 604, shade, blush, skin));
  path('M-70 420 L68 412 L70 482 L-31 529 L-69 483Z', shade);
  both(() => {
    path('M140 289 C203 246 188 360 145 371 L126 359Z', blush);
    path('M154 307 Q189 276 158 339Z', shade);
    path('M-1 670 L-1 647 Q106 612 151 519 L183 527 Q283 533 330 654Z', dress);
    path('M144 517 Q74 643 -2 632 L-2 651 Q91 631 164 522Z', shadow);
    path('M163 533 Q259 558 307 650 Q267 572 163 533', shine);
    path('M-1 565 Q75 546 97 501', '#ffe18a', 5);
    path('M-1 573 Q77 551 101 502', '#e29c42', 2);
  });
  path('M-16 570 L0 558 L16 570 L0 597Z', '#fff5c1');
  path('M0 597 L16 570 H0Z', gold);
  path('M-159 237 Q-149 84 0 98 Q154 91 160 252 L143 348 Q129 416 35 474 Q0 491 -35 474 Q-134 410 -145 347Z',
    gradient(c, -156, 251, 168, 330, blush, skin, skin, blush));
  both(() => {
    path('M117 214 L160 236 Q157 394 47 461 Q143 366 117 214', blush);
    path('M-4 116 Q142 97 151 240 Q88 170 -4 116', blush);
    path('M24 254 Q61 205 128 243 Q81 233 24 254', shadow);
    path('M26 254 L36 239 Q90 219 116 238Z', shadow);
    path('M25 289 Q65 226 129 268 L105 296Z', blush);
    path('M23 294 Q77 238 119 278 Q94 317 23 294', '#fff7e8');
    circle(c, 73, 286, 22, shadow);
    circle(c, 73, 286, 18, iris);
    circle(c, 73, 286, 12, '#120c23');
    circle(c, 66, 279, 5, '#ffffff');
    circle(c, 82, 293, 2.5, '#ffffff');
    path('M22 295 Q58 245 109 267 L130 255 L120 272 L135 267 Q126 278 112 281 Q72 253 22 295', shadow);
    path('M41 301 Q86 320 111 285 Q93 315 41 301', shadow);
    path('M94 332 L136 306 L116 325Z', '#fff1d17a');
    circle(c, 155, 359, 9, '#fff5cc');
    circle(c, 158, 401, 38, '#ffd763', 6);
    circle(c, 158, 401, 35, '#fffae2', 1);
    if (index === 1) {
      for (let j = 0; j < 16; j++) circle(c, 36 + (j * 17) % 70, 326 + Math.sin(j * 29) * 12, 1.8, shade);
      circle(c, 73, 288, 57, '#251d37', 6);
      path('M14 279 H-2 M129 272 L159 265', '#251d37', 6);
    }
  });
  path('M3 284 L-15 347 L5 352 L17 347 L-2 342Z', blush);
  path('M-16 347 Q2 361 18 346 Q2 367 -16 347', shade);
  path('M-50 391 L-14 376 L0 381 L14 376 L51 390 Q0 449 -50 391', '#b02354');
  path('M-44 392 Q0 402 44 391 Q1 439 -44 392', '#f75572');
  path('M-42 391 Q0 388 42 390 Q-2 403 -42 391', '#56142d');
  path('M-9 408 L13 405', '#ffcea4', 3);
  if (index === 0) {
    path('M62 117 C32 192 -115 125 -180 300 C-187 176 -138 48 -32 55 Q48 41 65 72 C191 8 242 236 174 319 Q152 163 62 117Z', hair);
    path('M62 106 C-9 191 -118 127 -161 267 Q-129 172 -56 162 Q49 152 62 106', shadow);
    path('M38 77 Q-100 45 -153 181 Q-78 94 38 77 M66 82 Q153 36 183 214 Q162 106 66 82', shine);
    path('M-135 183 Q-87 103 16 94 Q-84 120 -135 183', '#ffe1d9');
    path('M-123 158 Q-86 122 33 96 M88 79 Q141 67 174 152', '#f080ae', 2);
  } else {
    both(() => {
      path('M-2 65 Q192 6 175 300 Q134 208 73 189 Q5 158 -2 120Z', hair);
      path('M3 77 Q112 54 153 175 Q103 93 3 77', shine);
      path('M9 112 Q26 144 105 180 Q22 158 9 112', shadow);
      if (index === 2) path('M20 101 Q193 92 130 235 Q165 133 20 101', shine);
    });
  }
  return canvas;
}

function simulatedMesh() {
  const points = [];
  for (let row = 0; row < 18; row++) {
    const v = (row - 8.5) / 9, width = Math.sqrt(1 - v * v) * (147 - v * 14);
    for (let col = 0; col < 26; col++) {
      const u = (col + .5 * (row % 2) - 12.75) / 13;
      points.push({ x: 550 + u * width, y: 304 + v * 174 - u * u * 15 });
    }
  }
  for (const x of [477, 623]) {
    points.push({ x, y: 286 }, { x: x + 22, y: 286 }, { x, y: 264 }, { x: x - 22, y: 286 }, { x, y: 308 });
  }
  return points;
}

function overlay(c, frame, points, connections) {
  c.drawImage(frame, 0, 0);
  c.beginPath();
  const edge = (a, b) => {
    c.moveTo(points[a].x, points[a].y);
    c.lineTo(points[b].x, points[b].y);
  };
  if (connections) {
    for (const {start, end} of connections) edge(start, end);
  } else {
    for (let i = 0; i < 468; i++) {
      if (i % 26) edge(i, i - 1);
      if (i >= 26) {
        edge(i, i - 26);
        if (i % 26) edge(i, i - 27);
      }
    }
  }
  c.strokeStyle = connections ? '#fff7de50' : '#fffbef38';
  c.lineWidth = 1;
  c.stroke();
  c.fillStyle = '#fff7dec0';
  points.forEach(({x,y},i) => {
    if (i%3 === 0) circle(c,x,y,1.7,c.fillStyle);
  });
}

const signed = delta => (delta > 0 ? '+' : '−') + Math.abs(delta);

function callouts(c, lines) {
  const size = 34, step = 57, width = 560;
  c.save();
  c.textBaseline = 'middle';
  lines.forEach(({ line, delta }, i) => {
    const chars = Array.from(line.trim()), y = H - 16 - step * (lines.length - i), middle = y + 26;
    const score = signed(delta);
    c.font = `bold ${size}px Arial`;
    const lead = c.measureText(score).width + 18;
    c.font = `${size}px Arial`;
    let text = chars.join(''), n = Math.min(chars.length, 45);
    while (n && c.measureText(text).width > width) text = chars.slice(0, --n).join('').trimEnd() + '…';
    c.beginPath();
    c.roundRect(16, y, lead + c.measureText(text).width + 44, 51, 25);
    c.fillStyle = '#181428d9';
    c.fill();
    c.fillStyle = '#fff';
    c.fillText(text, 38 + lead, middle);
    c.font = `bold ${size}px Arial`;
    c.fillStyle = delta > 0 ? '#ffdc66' : '#cbb6ff';
    c.fillText(score, 38, middle);
  });
  c.restore();
}

// The model misses faces that are small in the picture, so look at the whole photo, then at closer square crops.
// The whole photo comes twice because the first look can still follow the previous picture's face.
function photoRegions(w, h) {
  const whole = { x: 0, y: 0, w, h }, regions = [whole, whole], short = Math.min(w, h);
  for (const side of [short, short * .55]) {
    const spots = length => {
      const n = Math.ceil((length - side) / (side / 2));
      return Array.from({ length: n + 1 }, (_, i) => n && i * (length - side) / n);
    };
    const off = ({ x, y }) => Math.hypot(x + side / 2 - w / 2, y + side / 2 - h / 2);
    regions.push(...spots(h).flatMap(y => spots(w).map(x => ({ x, y, w: side, h: side }))).sort((a, b) => off(a) - off(b)));
  }
  return regions;
}

const brokenLink = 'That bio link is broken. Here’s this one instead.';

export function initSelfie(root, onRecord, load = loadMesh) {
  root.innerHTML = `
    <div class="viewer sf-main">
      <canvas width="1100" height="650" class="sf-stage" aria-label="Portrait or photo with a face mesh"></canvas>
      <span class="source">Demo portrait</span>
    </div>
    ${resultBar('selfie')}
    <input type="file" accept="image/*" hidden>
    <div class="sf-note" role="status"></div>
    <div class="editor">
      <div class="sf-head"><label for="mock-bio">Fictional bio</label>
      <span>Only the text affects your score.</span>
      <button class="sf-surprise">Surprise me</button></div>
      <textarea id="mock-bio" spellcheck="false" rows="3" maxlength="${BIO_MAX}" placeholder="Try a coffee walk or a private jet…"></textarea>
    </div>
    <details><summary>Details</summary>
      <h3>Lines that moved the meter</h3><ol class="sf-lines"></ol>
      <h3>Try another fictional bio</h3><div class="sf-cards"></div>
      <h3>Score changes</h3><div class="sf-signals"></div>
    </details>`;
  const $ = selector => root.querySelector(selector);
  const screen = $('.sf-stage'), c = screen.getContext('2d');
  const frame = surface(), context = frame.getContext('2d');
  const art = profiles.map((_, i) => portrait(i));
  const cards = $('.sf-cards'), bio = $('textarea'), camera = $('.webcam span');
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  const simulated = simulatedMesh();
  const punchline = document.createElement('span');
  punchline.className = 'sf-sub';
  $('.result b').after(punchline);
  let result, image, name;
  let token = 0, live = false, model, edges, loading, landmarks, lastTime = -1, lastTimestamp = -1;
  // Mesh for the still image: the drawing for built-in portraits, real points for a photo,
  // null when the photo has no face, undefined until the model has looked.
  let mesh, search, photoNote = '';
  const note = text => { $('.sf-note').textContent = text; };
  const fallback = () => mesh === simulated ? 'The preview is simulated.' : 'Back to your photo.';
  // One shared load, so switching sources never starts a second one or drops the first.
  function getModel() {
    if (model) return Promise.resolve();
    if (loading) return loading;
    let late = false, timer;
    const attempt = load(() => !late);
    const limit = new Promise((_, reject) => { timer = setTimeout(reject, 45000, new Error('Face model timed out.')); });
    return loading = Promise.race([attempt, limit]).then(loaded => {
      model = loaded.detector;
      edges = loaded.edges;
    }, error => {
      late = true;
      attempt.then(loaded => loaded?.detector.close(), () => {});
      throw error;
    }).finally(() => {
      clearTimeout(timer);
      loading = null;
    });
  }
  function score() {
    result = scoreBio(bio.value);
    $('strong').textContent = result.score + ' / 100';
    $('.result b').textContent = result.verdict;
    punchline.textContent = result.subtitle;
    const top = $('.sf-lines');
    top.textContent = result.topLines.length ? '' :
      result.signals.length ? 'Every line broke even. The accountant is thrilled.' : 'Nothing yet. Your bio is suspiciously normal.';
    for (const {line,delta,reasons} of result.topLines) {
      const row = document.createElement('li'), points = document.createElement('b');
      const quote = document.createElement('span'), why = document.createElement('small');
      points.textContent = signed(delta);
      quote.textContent = line.trim();
      why.textContent = reasons.join(', ');
      quote.append(why);
      row.append(points, quote);
      top.append(row);
    }
    const list = $('.sf-signals');
    list.textContent = result.signals.length ? '' : 'No matching phrases yet.';
    for (const {label,delta} of result.signals) {
      const row = document.createElement('div');
      row.textContent = label + ' ' + signed(delta);
      list.append(row);
    }
  }
  function stop() {
    token++;
    video.srcObject?.getTracks().forEach(track => track.stop());
    video.srcObject = null;
    landmarks = search = null;
    lastTime = -1;
    live = false;
    camera.textContent = 'Use webcam';
    note(photoNote);
  }
  function changeSource(index, source, title, points) {
    photoNote = '';
    stop();
    image = source;
    mesh = points;
    name = title;
    Array.from(cards.children).forEach((button, i) => button.setAttribute('aria-pressed', index === i));
  }
  profiles.forEach(({handle, bio: caption}, i) => {
    const button = document.createElement('button');
    const thumb = document.createElement('canvas');
    thumb.width = thumb.height = 140;
    thumb.getContext('2d').drawImage(art[i], 260, 0, 580, 580, 0, 0, 140, 140);
    const text = document.createElement('span');
    text.textContent = handle;
    button.append(thumb, text);
    button.onclick = () => {
      changeSource(i, art[i], 'Demo portrait', simulated);
      edit(caption);
    };
    cards.append(button);
  });
  changeSource(0, art[0], 'Demo portrait', simulated);
  setBio(profiles[0].bio);
  function setBio(text) {
    bio.value = text;
    score();
  }
  function linkNote(show) {
    if (show || $('.sf-note').textContent === brokenLink) $('.sf-note').textContent = show ? brokenLink : '';
  }
  // The address bar must not keep a bio that is no longer in the box.
  function edit(text) {
    if (location.hash.startsWith('#bio=')) history.replaceState(null, '', location.pathname + location.search);
    linkNote(false);
    text == null ? score() : setBio(text);
  }
  bio.oninput = () => edit();
  function loadLink() {
    if (!location.hash.startsWith('#bio=')) return;
    const shared = decodeBio(location.hash);
    if (shared) setBio(shared);
    linkNote(!shared);
  }
  loadLink();
  addEventListener('hashchange', loadLink);
  $('.sf-surprise').onclick = () => {
    const others = surpriseBios.filter(text => text !== bio.value);
    edit(others[Math.floor(Math.random() * others.length)]);
  };
  const input = $('input');
  async function photo(file) {
    if (!file) return;
    stop();
    const id = token;
    try {
      const bitmap = await createImageBitmap(file);
      if (id !== token) return bitmap.close();
      const still = surface(), scale = Math.min(W / bitmap.width, H / bitmap.height), pen = still.getContext('2d');
      still.width = Math.max(1, Math.round(bitmap.width * scale));
      still.height = Math.max(1, Math.round(bitmap.height * scale));
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(bitmap, 0, 0, still.width, still.height);
      bitmap.close();
      changeSource(-1, still, 'Local photo');
      loadPhotoMesh(still);
    } catch {
      if (id === token) note('Could not open this picture. Try a JPEG or PNG.');
    }
  }
  function setPhotoNote(text) {
    photoNote = text;
    if (!live) note(text);
  }
  async function loadPhotoMesh(still) {
    if (!model && !navigator.onLine) return setPhotoNote('The face mesh needs a connection. Showing the photo without it.');
    setPhotoNote('Looking for a face…');
    try {
      await getModel();
    } catch {
      if (image === still) setPhotoNote('Face mesh unavailable. Showing the photo without it.');
    }
  }
  function* searchPhoto(rect) {
    const crop = document.createElement('canvas'), scale = rect.w / image.width;
    for (const { x, y, w, h } of photoRegions(image.width, image.height)) {
      crop.width = Math.round(w);
      crop.height = Math.round(h);
      crop.getContext('2d').drawImage(image, x, y, w, h, 0, 0, crop.width, crop.height);
      const place = { x: rect.x + x * scale, y: rect.y + y * scale, w: w * scale, h: h * scale };
      let points;
      // Extra looks at a found face let the points settle.
      for (let i = 0; i < 3 && (points || !i); i++) {
        lastTimestamp = meshTimestamp(lastTimestamp + 99, performance.now());
        points = faceInFrame(model, crop, place, lastTimestamp);
      }
      if (points) return points;
      yield;
    }
    return null;
  }
  // One region per frame, so the page stays responsive.
  function findPhotoFace(rect) {
    try {
      const { done, value } = (search ??= searchPhoto(rect)).next();
      if (!done) return;
      mesh = value;
      setPhotoNote(mesh ? '' : 'No face found, so no mesh. The bio still counts.');
    } catch {
      mesh = null;
      setPhotoNote('Face mesh unavailable. Showing the photo without it.');
    }
    search = null;
  }
  input.onchange = () => { photo(input.files[0]); input.value = ''; };
  $('.sf-file').onclick = () => input.click();
  $('.sf-main').ondragover = e => { e.preventDefault(); };
  $('.sf-main').ondrop = e => { e.preventDefault(); photo(e.dataTransfer.files[0]); };
  $('.sf-rec').onclick = () => onRecord();

  $('.webcam').onclick = async () => {
    if (live) return stop();
    if (!model && !navigator.onLine) {
      note('Live mesh needs a connection. ' + fallback());
      return;
    }
    const id = ++token;
    live = true;
    camera.textContent = 'Cancel';
    note('Loading face tracking…');
    try {
      await getModel();
      if (token !== id) return;
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (token !== id) return stream.getTracks().forEach(track => track.stop());
      video.srcObject = stream;
      stream.getVideoTracks()[0].onended = () => {
        if (token !== id) return;
        stop();
        note('The camera disconnected. ' + fallback());
      };
      await video.play();
      if (token !== id) return;
      camera.textContent = 'Stop camera';
      note('');
    } catch {
      if (token !== id) return;
      stop();
      note('Mesh unavailable. Check camera access and connection. ' + fallback());
    }
  };

  function tick(dt, recordingSeconds) {
    const recText = recordingSeconds == null ? 'Record' : 'Stop';
    if ($('.sf-rec span').textContent !== recText) $('.sf-rec span').textContent = recText;
    const playing = live && video.srcObject && video.readyState >= 2;
    const source = playing ? video : image;
    const w = source.videoWidth || source.width, h = source.videoHeight || source.height;
    const scale = Math.min(W / w, H / h);
    const rect = { x: (W - w * scale) / 2, y: (H - h * scale) / 2, w: w * scale, h: h * scale };
    context.fillStyle = '#10192b';
    context.fillRect(0, 0, W, H);
    context.drawImage(source, rect.x, rect.y, rect.w, rect.h);
    if (playing && video.currentTime - lastTime > .065) {
      lastTime = video.currentTime;
      try {
        lastTimestamp = meshTimestamp(lastTimestamp, performance.now());
        landmarks = faceInFrame(model, video, rect, lastTimestamp);
      } catch {
        stop();
        note('Live mesh paused. ' + fallback());
      }
    } else if (!live && mesh === undefined && model) findPhotoFace(rect);
    const sourceName = playing ? 'Webcam' : name;
    if ($('.source').textContent !== sourceName) $('.source').textContent = sourceName;
    const points = playing ? landmarks : mesh;
    if (points) overlay(c, frame, points, points !== simulated && edges);
    else c.drawImage(frame, 0, 0);
    callouts(c, result.topLines);
  }
  return {
    tick, stop,
    drawExport: ctx => drawExport(ctx, screen, result.score + ' / 100', result.verdict + '. ' + result.subtitle),
    shareText: () => bioShareText(result),
    shareHash: () => encodeBio(bio.value),
  };
}

export { surface, portrait, simulatedMesh, overlay };
