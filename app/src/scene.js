import { VIEW, FOCAL, mulberry32 } from './view.js';

const { w: W, h: H } = VIEW;
const BODY = 1.7, PI = Math.PI;

// Screen endpoints, depth endpoints (m), seconds per traverse, phase and box width.
const paths = [
  [168, 98, 4.65, 6.65, 7.2, .1, .38],
  [371, 292, 6.45, 13.5, 10.4, 1.3, .41],
  [455, 636, 5, 8.2, 7.1, -.08, .39],
  [747, 827, 6.9, 15.5, 10.2, .06, .42],
  [942, 997, 4.55, 6.6, 8.2, .97, .38],
];

const backdrops = [];

export class DemoScene {
  constructor(seed, sceneIndex = 0) {
    this.t = 0;
    this.scene = sceneIndex;
    const rng = mulberry32(seed);
    this.walkers = paths.map(([a, b, z0, z1, duration, offset, width], i) => {
      const x0 = (a - W / 2) * z0 / FOCAL;
      const x1 = (b - W / 2) * z1 / FOCAL;
      return { x0, z0, dx: x1 - x0, dz: z1 - z0, duration, width,
        offset: offset + .1 * rng() + sceneIndex * .45, style: (i + sceneIndex) % 5 };
    });
    this.step(0);
  }

  step(dt) {
    this.t += dt;
    for (const w of this.walkers) {
      const phase = PI * (this.t / w.duration + w.offset);
      const progress = .5 - .5 * Math.cos(phase);
      const speed = .5 * PI * Math.sin(phase) / w.duration;
      w.x = w.x0 + w.dx * progress;
      w.z = w.z0 + w.dz * progress;
      w.vx = w.dx * speed;
      w.vz = w.dz * speed;
      w.go = Math.abs(Math.sin(phase));
      const height = BODY * FOCAL / w.z;
      const width = w.width * height;
      w.box = { x: W / 2 + w.x * FOCAL / w.z - width / 2, y: Math.max(247 - .135 * height, 424 - height),
        w: width, h: height };
    }
  }

  detections() {
    return this.walkers.map(w => ({ box: { ...w.box }, cls: 'person', height: BODY }));
  }

  draw(c) {
    backdrops[this.scene] ??= paintBackdrop(this.scene);
    c.drawImage(backdrops[this.scene], 0, 0, W, H);
    if (this.scene === 0) {
      for (let i = 1; i <= 23; i++) {
        const x = 174 + (i * 121.7 + 16 * this.t) % 714;
        const y = 355 + i * 31 % 46;
        rect(c, '#abfaff98', x, y, 11 + Math.sin(this.t * 3 + i) * 10, 1.3);
      }
    }
    for (const w of this.walkers) drawGuest(c, w, this.t);
  }
}

function gradient(c, x, y, u, v, ...colors) {
  const g = c.createLinearGradient(x, y, u, v);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function rect(c, color, ...bounds) {
  c.fillStyle = color;
  c.fillRect(...bounds);
}

function path(c, color, d, thickness = 0, p = new Path2D(d)) {
  if (thickness) {
    c.lineWidth = thickness;
    c.strokeStyle = color;
    c.stroke(p);
  } else {
    c.fillStyle = color;
    c.fill(p);
  }
}

function oval(c, color, x, y, rx, ry = rx) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, 2 * PI);
  c.fillStyle = color;
  c.fill();
}

function glow(c, color, x, y, radius, h = radius) {
  c.save();
  c.translate(x, y);
  c.scale(radius, h);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  rect(c, g, -1, -1, 2, 2);
  c.restore();
}

function skyline(c, r, scene) {
  const sky = [
    ['#111139', '#372467', '#874494', '#ec6686', '#ffb77c'],
    ['#07112b', '#102957', '#144979', '#6e4195', '#ff6e93'],
    ['#231035', '#591548', '#b3376d', '#fa635c', '#ffb578'],
  ][scene];
  rect(c, gradient(c, 0, 0, 0, 265, ...sky), 0, 0, W, 360);
  for (let i = 0; i < 350; i++) {
    oval(c, '#ffe6d7' + (r() > .8 ? 'ab' : '60'), W * r(), r() * 162, r() * .94);
  }
  const sun = scene === 1 ? 637 : 429;
  glow(c, '#ff9956bf', sun, 215, 363, 178);
  glow(c, '#ffb659b5', sun, 204, 156, 138);
  oval(c, gradient(c, 0, 135, 0, 242, '#fff5cb', '#ffd88e', '#ff9374'), sun, 209, 62);
  for (let i = 0; i < 5; i++) rect(c, '#fc8a73', sun - 62, 206 + i * 8, 124, 1 + i * .8);
  for (let i = 0; i < 72; i++) {
    const x = r() * W, y = 70 + r() * 143;
    const color = i % 2 ? '#ffb1a239' : '#47206629';
    oval(c, color, x, y, 12 + r() * 80, .4 + r() * 1.7);
  }
  for (let i = 0; i < 2; i++) {
    let d = 'M0 325';
    for (let x = 0; x < W + 15; x += 15) {
      d += 'L' + x + ' ' + (233 + i * 22 + 13 * Math.sin(x / 55) + 6 * Math.sin(x / 27) - 9 * r());
    }
    path(c, i ? '#73366d' : '#a64b79', d + 'V325Z');
  }
  function tower(x, y, w, depth) {
    const side = Math.floor(w * .28);
    const top = ['#723668', '#48275e', '#211947', '#14143a'][depth];
    rect(c, gradient(c, 0, y, 0, 355, top, '#201743'), x, y, w, 365 - y);
    rect(c, '#080d3499', x, y, side, 364 - y);
    rect(c, '#ffa19d65', x + side, y, w - side, 1);
    rect(c, '#090e384a', x + side + 2, y - 5, w * .4, 5);
    if (r() > .58) {
      const a = x + side + 1, b = y - 7 - 22 * r();
      rect(c, top, a, b, 1.4, y - b);
      oval(c, '#ff696c', a, b, 1.45);
      glow(c, '#ff3f5799', a, b, 6);
    }
    const sw = [3, 4, 6, 7][depth];
    const hue = ['#ffb284', '#ffd793', '#ff85aa', '#8fbffb', '#c197ff'][Math.floor(5 * r())];
    for (let yy = y + 4; yy < 350; yy += sw + 1) {
      for (let xx = x + 2; xx < x + w - sw + 2; xx += sw) {
        const intensity = r();
        if (intensity < .4) continue;
        c.globalAlpha = (intensity - .33) * (depth === 0 ? .78 : 1.32);
        rect(c, r() > .84 ? '#ffe5bc' : hue, xx, yy, sw * .56, sw * .48);
      }
    }
    c.globalAlpha = 1;
  }
  for (let j = 0; j < 3; j++) {
    for (let x = -8; x < W;) {
      const w = 8 + r() * (13 + j * 17);
      tower(x, 264 + j * 36 - r() * (37 + j * 34), w, j);
      x += w + r() * 4;
    }
  }
  for (const [x, y, w, color] of [[69, 159, 50, '#659bff'], [206, 128, 54, '#ff728f'],
    [277, 201, 40, '#90a3ff'], [625, 162, 43, '#ff9775'], [679, 87, 51, '#fd65ae'],
    [813, 179, 44, '#92c5ff'], [912, 137, 57, '#cd8eff'], [996, 110, 45, '#ff8a7c']]) {
    tower(x, y, w, 3);
    for (let i = 1; i <= 2; i++) {
      rect(c, '#221842', x + 5 * i, y - 8 * i, w - 10 * i, 8);
      rect(c, color, x + 5 * i, y - 8 * i, w - 10 * i, 1.5);
    }
    rect(c, '#171435', x + w * .5, y - 35, 2, 20);
    oval(c, '#ff8394', x + w * .5, y - 35, 1.6);
    rect(c, color, x + w - 2, y, 2, 293 - y);
    glow(c, color + '69', x + w, (y + 293) / 2, 8, 293 - y);
  }
  glow(c, '#fc6f776b', sun, 251, 250, 81);
}

function palm(c, r, x, y, size) {
  c.save();
  c.translate(x, y);
  c.scale(size, Math.abs(size));
  path(c, '#100d28', 'M-72 330Q-5 138 -4 0L5 0Q12 126 -47 330Z');
  path(c, '#432147', 'M-47 330Q12 126 5 0Q17 132 -43 330Z');
  for (const [angle, length, bend] of [[-2.86, 169, -85], [-2.5, 145, -54], [-2.1, 116, 4],
    [-1.38, 150, 60], [-.86, 176, 52], [-.46, 193, 64], [-.06, 189, 104],
    [.34, 149, 93], [.78, 127, 90], [1.29, 98, 41], [2.58, 117, -60]]) {
    c.save();
    c.rotate(angle);
    path(c, '#0c1029', 'M0 0 Q' + length * .65 + ' -16 ' + length + ' ' + bend, 2);
    for (let j = 0; j < 46; j++) {
      const t = j / 46, x = length * t * (1.3 - .3 * t), y = bend * t * t - 32 * t * (1 - t);
      for (const sign of [-1, 1]) {
        const u = (13 + r() * 25) * Math.sin(Math.PI * (.16 + .84 * t)) ** .7;
        const dy = u * (.57 * sign + .65 * bend / length);
        path(c, r() < .5 ? '#0e1029' : '#16112f',
          `M${x} ${y}q${u * .7} ${dy * .26} ${u} ${dy}q${-u * .46} ${-dy * .86} ${-u - 4} ${-dy}Z`);
      }
    }
    c.restore();
  }
  c.restore();
}

function strings(c) {
  for (const [a, b, top, sag, step] of [[-30, 549, -15, 80, 46], [545, 1130, -15, 63, 43],
    [-123, 335, 27, 84, 50], [795, 1190, 8, 81, 49]]) {
    const y = t => top + sag * 4 * t * (1 - t) - (a === -123 ? 44 : a === 795 ? -12 : 0) * t;
    path(c, '#100d24', `M${a} ${top} Q${(a + b) / 2} ${2 * sag + (top + y(1)) / 2} ${b} ${y(1)}`, 2);
    for (let x = a + 17; x < b; x += step) {
      const h = y((x - a) / (b - a));
      rect(c, '#130e26', x - 1.9, h - .6, 3.8, 7);
      glow(c, '#ff934778', x, h + 8, 24);
      glow(c, '#ffae63ea', x, h + 8, 10);
      oval(c, '#fff7c4', x, h + 8, 3.1, 4.3);
    }
  }
}

function terrace(c, r, scene) {
  rect(c, '#18112c', 0, 355, W, 265);
  rect(c, '#221f517d', 0, 293, W, 62);
  for (let x = 1; x < W; x += 90) {
    rect(c, '#0d1128', x, 294, 4, 67);
    rect(c, '#efa8ca88', x + 4, 294, 1, 67);
    path(c, '#e2c2ff11', `M${x + 6} 295h34l-24 58h-10Z`);
  }
  rect(c, '#150f2b', 0, 290, W, 6);
  rect(c, '#ff9b9d', 0, 290, W, 1);
  rect(c, '#ef678d', 0, 353, W, 2);
  rect(c, gradient(c, 0, 355, 0, H, '#563667', '#251c4a', '#120f24'), 0, 357, W, H);
  const edge = scene === 1 ? '#ed4e6e' : '#47e9ff';
  for (const [x, color, w] of [[66, '#ff3c85', 151], [258, '#8865ff', 137], [428, '#ff7862', 130],
    [671, '#9272ff', 128], [816, '#5787ff', 165], [1050, '#ff3c85', 185]]) {
    glow(c, color + '85', x, 390, w, 360);
    for (let i = 0; i < 610; i++) {
      rect(c, color + '27', x + (r() - r()) * w, 363 + r() * 264, 2 + 25 * r(), .36 + r());
    }
  }
  for (let i = -8; i <= 8; i++) {
    path(c, '#17132fa5', `M${550 + i * 75} 355L${550 + i * 220} 620`, 1.3);
  }
  for (const y of [369, 392, 427, 478, 553]) {
    rect(c, '#100e2bb8', 0, y, W, 1.4);
    rect(c, '#ffcfff35', 0, y + 1.4, W, 1);
  }
  if (scene === 0) {
    path(c, gradient(c, 0, 353, 0, 407, '#008bb8', '#124185', '#2ba7c9'), 'M186 355H915L996 403H102Z');
    for (let i = 0; i < 670; i++) {
      const t = r();
      rect(c, r() < .5 ? '#80faff66' : '#ac9cff77', 184 - t * 80 + r() * (707 + t * 160), 356 + t * 45, r() * 29, r() * 1.7);
    }
    rect(c, edge, 95, 403, 902, 3);
    glow(c, '#57e5ff85', 550, 406, 550, 11);
  }
  if (scene !== 0) return;
  for (let s = 0; s < 2; s++) {
    c.save();
    if (s) { c.translate(W, 0); c.scale(-1, 1); }
    path(c, '#120f21', 'M0 343H197L251 382V425H0Z');
    path(c, '#45234c', 'M0 338H200L214 377H0Z');
    path(c, '#341d40', 'M0 374H215L248 388H0Z');
    for (let i = 1; i < 4; i++) path(c, '#17132b', `M${i * 52} 339l12 35 32 14`, 2);
    rect(c, '#e465a7', 0, 338, 202, 2);
    rect(c, '#fc438e', 0, 417, 249, 3);
    glow(c, '#ff318199', 116, 424, 202, 39);
    oval(c, '#0d0d22', 253, 442, 37, 5);
    rect(c, '#181328', 248, 389, 8, 54);
    oval(c, '#131122', 253, 391, 57, 9);
    oval(c, '#ae557d', 253, 387, 57, 7);
    for (const xx of [234, 267]) {
      rect(c, '#5f3050', xx - 7, 367, 14, 20);
      rect(c, '#ffd38b', xx - 5, 369, 10, 17);
      glow(c, '#ff9549b3', xx, 376, 38);
    }
    c.restore();
  }
}

function paintBackdrop(scene) {
  const cv = document.createElement('canvas');
  cv.width = 2 * W; cv.height = 2 * H;
  const c = cv.getContext('2d'), r = mulberry32(107 + scene);
  c.scale(2, 2);
  skyline(c, r, scene);
  terrace(c, r, scene);
  if (scene === 0) {
    palm(c, r, 70, 72, 1);
    palm(c, r, 1040, 103, -.92);
    strings(c);
  } else if (scene === 1) valet(c);
  else club(c, r);
  // Painted at 2x for clean edges, kept at 1x so each frame is a plain copy.
  const small = document.createElement('canvas');
  small.width = W; small.height = H;
  const s = small.getContext('2d');
  s.imageSmoothingQuality = 'high';
  s.drawImage(cv, 0, 0, W, H);
  return small;
}

const shapes = new Map();
function shape(c, color, d, thickness) {
  if (!shapes.has(d)) shapes.set(d, new Path2D(d));
  path(c, color, d, thickness, shapes.get(d));
}

function drawGuest(c, w, t) {
  const { x, y, w: width, h } = w.box;
  const s = h / 300, center = x + width / 2, bottom = y + h - 5 * s;
  const suit = w.style === 1 || w.style === 4;
  c.save();
  c.translate(center, bottom);
  c.scale(w.x0 < 0 ? s : -s, s);
  oval(c, '#0c091db0', 0, 0, 49, 6);
  glow(c, '#07051aba', 0, 27, 86, 59);
  c.translate(0, -289);
  const body = '#100e21', dark = '#0b0b1c';
  const pink = '#ff819c', blue = '#5ccaf8';
  const swing = Math.sin(t * 4.3 + w.style) * w.go;
  for (const k of [-1, 1]) {
    c.save();
    c.translate(k * 10, 143);
    c.rotate(k * (.095 + swing * .105));
    if (suit) {
      shape(c, dark, 'M-16 -14L15 -14 10 69 8 137H-10L-14 77Z');
      shape(c, '#28203e', 'M-12 -6L2 57 -6 78 -7 114 -12 77Z');
      shape(c, dark, 'M-9 130L7 131Q12 138 21 139Q27 140 26 146H-10Z');
    } else {
      shape(c, body, 'M-15 -12H16Q17 17 10 53Q9 60 11 69Q10 85 4 114L4 132L-4 133Q-5 119 -9 104Q-16 82 -10 61Q-20 4 -15 -12');
      shape(c, dark, 'M-5 126L4 126Q10 138 17 140L20 146H7L-4 134L-5 146H-7Z');
      shape(c, '#4a2549', 'M-13 14L-8 64Q-11 78 -5 111Q-16 83 -10 61Z');
    }
    shape(c, k < 0 ? '#d06c9f' : '#7694bb', suit ? 'M-15 7L-14 72 -10 129' : 'M-15 10Q-14 32 -10 61Q-15 82 -7 110', .95);
    c.restore();
  }
  c.translate(0, 1.7 * Math.cos(t * 3 + w.style));
  c.transform(1, 0, .015 * Math.sin(t * 1.7 + w.style), 1, -1, 0);
  if (suit) {
    shape(c, dark, 'M-9 38L-36 49Q-43 61 -43 113L-30 141 -26 158H26L25 114L34 138 48 117 39 54 14 37Z');
    shape(c, '#201b36', 'M-9 38L-35 51L-31 85 -23 106 -28 154H3L11 97 10 51Z');
    shape(c, '#4d3457', 'M-8 40L9 94 15 43Z');
    shape(c, '#0f1020', 'M-9 39L-23 58 -16 58 -21 62 9 101Z');
    shape(c, pink, 'M-41 89Q-39 55 -35 50L-10 39', 1.6);
    shape(c, blue, 'M13 38L38 53 46 108', 1.4);
  } else {
    shape(c, body, 'M-8 37L-28 46Q-34 49 -35 60L-47 103 -31 148 -25 145 -34 102 -23 69H21L30 100 21 123 28 129 43 103 35 62Q34 46 21 43L8 36Z');
    shape(c, pink, 'M-46 104L-34 56Q-32 46 -24 45L-8 37', 1.4);
    shape(c, blue, 'M17 43Q30 44 33 58L41 99', 1.25);
    shape(c, dark, 'M-23 62Q-1 72 21 58L26 76Q26 82 19 90L16 100Q37 137 32 174Q-1 184 -37 173Q-34 127 -19 102Z');
    shape(c, '#291736', 'M-21 62L-15 102Q-29 133 -28 173L-17 176Q-19 140 -4 107Z');
    shape(c, '#b35c92', 'M-20 102Q-34 133 -36 172', 1.3);
    shape(c, '#7590c4', 'M17 102Q34 136 31 170', 1.25);
    shape(c, '#e6a876', 'M-20 101Q0 105 17 101', 1.15);
    shape(c, dark, 'M-22 67L-25 46M20 66L22 44', 3);
  }
  shape(c, body, 'M-10 27L-12 42 11 53 10 37 16 36Q19 36 19 30L22 29 19 22Q18 5 6 5Q-22 3 -16 22Z');
  shape(c, '#ffc29a', 'M17 14L19 23 22 29 19 30Q19 36 16 36H11', 1.1);
  if (suit) {
    shape(c, dark, 'M-12 35Q-22 19 -17 10L-20 8Q-14 0 -1 3Q13 -3 22 10L20 16Q11 13 3 18V25L-4 22 -6 33Z');
  } else {
    shape(c, dark, 'M-6 48Q-5 14 17 12Q14 1 2 2Q-19 -1 -21 23Q-20 41 -31 56Q-33 76 -21 88Q-22 80 -20 77Q-15 90 -4 93Q-13 81 -6 65Q-3 55 -6 48Z');
    shape(c, '#592648', 'M-10 8Q-18 19 -14 34Q-9 44 -20 64Q-13 45 -19 33Q-21 19 -10 8Z');
    oval(c, '#ffcc84', 4, 31, 1.8, 2.7);
    if (w.style === 2) {
      oval(c, dark, -15, 9, 11, 9);
      shape(c, '#26162c', 'M-19 8Q-43 21 -27 41Q-16 61 -36 78Q-24 74 -21 64Q-9 46 -20 31Q-26 16 -15 12Z');
    }
    if (w.style === 3) {
      shape(c, '#361a40', 'M-21 90Q-27 138 -43 195Q-6 208 45 194Q24 135 20 90Z');
      shape(c, '#9c5a94', 'M-21 90Q-27 138 -43 195M20 90Q22 120 45 194', 1.8);
      shape(c, '#180e28', 'M4 1Q-36 -1 -29 47Q-20 43 -9 54L1 38Z');
    }
  }
  shape(c, '#ee79a1', 'M-18 18Q-16 0 4 3', 1.35);
  c.restore();
}

function valet(c) {
  for (const x of [0, 909]) {
    rect(c, '#141034', x, 0, 191, 373);
    for (let j = x; j <= x + 191; j += 29) {
      rect(c, '#482556', j, 0, 15, 371);
      rect(c, '#fa7097', j, 0, 2, 371);
    }
  }
  path(c, '#140f29', 'M0 0H1100V151L887 88H208L0 151Z');
  for (let j = 0; j < 5; j++) {
    const y = 80 - j * 19;
    path(c, j === 0 ? '#ff98ab' : '#823d68', `M0 ${y + 63}L208 ${y}H887L1100 ${y + 63}`, 3);
    for (let x = 46; x < W; x += 66) {
      const h = y + Math.max(0, Math.abs(x - 550) - 344) * .3;
      oval(c, '#ffe1b0', x, h - 8, 5, 2);
      glow(c, '#ffae6977', x, h - 8, 18);
    }
  }
  for (let i = 0; i < 2; i++) {
    c.save();
    if (i) { c.translate(W, 0); c.scale(-1, 1); }
    c.translate(-34, i ? 21 : 3);
    oval(c, '#0b0d20', 239, 393, 235, 17);
    path(c, gradient(c, 0, 263, 0, 388, '#685279', '#241b38', '#141324', '#3c2550'),
      'M8 308L68 299Q133 251 246 271L329 315Q410 319 440 345L451 386H0Z');
    path(c, '#111529', 'M81 304Q141 261 243 277L304 313Z');
    path(c, '#967dae', 'M163 271L155 307M81 304L304 313M243 277L304 313 335 316', 3);
    path(c, '#fa7caa', 'M13 326L345 334 403 346', 2);
    path(c, '#ffdebc', 'M360 339L426 345 438 357 389 353Z');
    glow(c, '#ffeac68c', 418, 349, 86, 34);
    for (const x of [81, 338]) {
      oval(c, '#090d1c', x, 373, 34);
      oval(c, '#72618c', x, 373, 22);
      oval(c, '#221934', x, 373, 19);
      for (let j = 0; j < 8; j++) {
        path(c, '#987794', `M${x} 373l${19 * Math.cos(j * PI / 4)} ${19 * Math.sin(j * PI / 4)}`, 2);
      }
    }
    c.restore();
  }
  path(c, '#ad2a57', 'M508 362H592L761 619H339Z');
  path(c, '#ffaf6c', 'M506 362L341 619M594 362L759 619', 3);
  c.font = '800 36px Display';
  c.textAlign = 'center';
  rect(c, '#170f28', 441, 9, 218, 58);
  c.fillStyle = '#ffdbb3';
  c.fillText('V A L E T', W / 2, 51);
}

function club(c, r) {
  rect(c, '#50144450', 0, 0, W, 359);
  for (let x = 0; x < W; x += 94) {
    rect(c, '#150f28', x, 0, 8, 354);
    rect(c, '#ed6272', x, 0, 1, 354);
  }
  for (let i = 0; i < 2; i++) {
    c.save();
    if (i) { c.translate(W, 0); c.scale(-1, 1); }
    rect(c, '#130d24', 0, 0, 329, 351);
    for (let y = 101; y < 352; y += 75) {
      glow(c, '#fa33748a', 165, y, 270, 72);
      for (let x = 3; x < 314; x += 18 + r() * 6) {
        const height = 31 + r() * 32;
        rect(c, '#18102a', x + 5, y - height, 6, 28);
        rect(c, '#211630', x, y - height * .68, 16, height * .68);
        rect(c, r() > .5 ? '#c26791' : '#a65380', x, y - height * .51, 16, 11);
        rect(c, '#ffcb94', x + 5, y - height, 6, 3);
        rect(c, '#fc769a', x, y - height * .65, 1, height * .62);
      }
      rect(c, '#ff678b', 0, y, 329, 3);
      rect(c, '#fdc2aa', 0, y, 329, 1);
    }
    c.restore();
  }
  rect(c, '#1e102b', 0, 319, W, 90);
  rect(c, '#d24a80', 0, 319, W, 8);
  for (let x = 0; x < W; x += 16) rect(c, '#642650', x, 330, 5, 79);
  rect(c, '#fc7087', 0, 404, W, 5);
  for (let x = 77; x < W; x += 154) {
    const y = x % 4 === 1 ? 54 : 96;
    rect(c, '#090d1b', x, 0, 3, y);
    glow(c, '#ff7385c8', x, y, 86);
    oval(c, '#ffbd86', x, y, 22);
    oval(c, '#ffeeae', x, y, 17);
    rect(c, '#2b1432', x - 9, y - 28, 18, 10);
  }
}
