import { surface, portrait, simulatedMesh } from './selfie.js';
import { LOOP, POP, popText } from './talk-timing.js';

// Lids and lips continue the vector portrait in selfie.js, in its own coordinates.
const lash = '#160d23', lidColor = '#b9694f', crease = '#682940';

function paint(c, d, color, width = 0) {
  const p = new Path2D(d);
  if (width) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(p);
  } else {
    c.fillStyle = color;
    c.fill(p);
  }
}

function eyelids(c, lid) {
  if (!lid) return;
  const y = 238 + 94 * lid;
  for (const side of [1,-1]) {
    c.save();
    c.scale(side,1);
    paint(c,`M20 294 Q70 234 126 270 Q88 ${y} 20 294Z`,lidColor);
    paint(c,'M27 285 Q70 243 117 264',crease,2);
    paint(c,`M20 294 Q88 ${y} 126 270`,lash,6);
    if (lid > .8) paint(c,'M99 299 L107 308 M112 289 L122 297 M121 279 L133 284',lash,3);
    c.restore();
  }
}

const outer = drop => `M-50 391 L-14 376 L0 381 L14 376 L51 390 Q0 ${449+2*drop} -50 391Z`;
function mouth(c, drop) {
  if (!drop) return;
  const inner = `M-42 391 Q0 388 42 390 Q-2 ${403+2*drop} -42 391Z`;
  paint(c,outer(drop),'#b02354');
  paint(c,`M-44 392 Q0 ${402+2*drop} 44 391 Q1 ${439+2*drop} -44 392Z`,'#f75572');
  paint(c,inner,'#56142d');
  c.save();
  c.clip(new Path2D(inner));
  paint(c,`M-26 ${402+drop} Q0 ${388+drop} 26 ${402+drop} V450 H-26Z`,'#c93a5c');
  paint(c,`M-33 386 H33 V${390+drop*.3} Q0 ${394+drop*.45} -33 ${390+drop*.3}Z`,'#fff7e8');
  c.restore();
  paint(c,`M-9 ${409+drop} L13 ${406+drop}`,'#ffcea4',3);
}

// Slow push-in at the peak, hard cut back for the punchline. No rotation: a rotated full-stage
// blit costs far more than a scaled one without a GPU.
export function pose({t}, calm) {
  if (calm) return {zoom:1,x:0,y:0};
  const push = t >= 10 && t < 14 ? (t-10)/4 : 0, turn = 2*Math.PI*t/LOOP;
  return {zoom:1.04+.09*push*push,x:8*Math.sin(turn*3),y:5*Math.sin(turn*8)};
}

const bends = ({y},i) => i < 468 && y > 392;
export function bendMesh(points, opening) {
  return points.map((p,i) => bends(p,i) ?
    {x:p.x,y:p.y+24*opening*Math.max(0,1-Math.abs(p.x-550)/130)*Math.max(.35,1-(p.y-392)/120)} : p);
}

// Same grid as overlay() in selfie.js, drawn as one path of lines and one of dots.
const edges = [];
for (let i=0;i<468;i++) {
  if (i%26) edges.push([i,i-1]);
  if (i >= 26) {
    edges.push([i,i-26]);
    if (i%26) edges.push([i,i-27]);
  }
}
function net(c, points, lines, dots) {
  c.beginPath();
  for (const [a,b] of lines) {
    c.moveTo(points[a].x,points[a].y);
    c.lineTo(points[b].x,points[b].y);
  }
  c.lineWidth = 1;
  c.strokeStyle = '#fffbef38';
  c.stroke();
  c.beginPath();
  for (const i of dots) {
    const {x,y} = points[i];
    c.moveTo(x+1.7,y);
    c.arc(x,y,1.7,0,2*Math.PI);
  }
  c.fillStyle = '#fff7dec0';
  c.fill();
}

const layer = (alpha, ...art) => {
  const canvas = surface(), c = canvas.getContext('2d',{alpha});
  for (const item of art) c.drawImage(item,0,0);
  return canvas;
};
// The mouth, jaw mesh and lip outline are baked once per step. A step is 3 px of jaw at most.
const STEPS = 16, JAW = [400,370,300,125];

export function demoPortrait() {
  const art = portrait(2), mesh = simulatedMesh(), moving = mesh.map(bends), jaws = [], still = layer(true);
  const dots = mesh.map((_,i) => i).filter(i => i%3 === 0);
  net(still.getContext('2d'),mesh,edges.filter(([a,b]) => !moving[a] && !moving[b]),dots.filter(i => !moving[i]));
  const jawEdges = edges.filter(([a,b]) => moving[a] || moving[b]), jawDots = dots.filter(i => moving[i]);
  // Opaque layers skip blending, which matters for a full-stage blit.
  const bare = layer(false,art), ready = layer(false,art,still);
  const bake = step => {
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d'), drop = 24*step/STEPS;
    [canvas.width,canvas.height] = JAW.slice(2);
    c.lineCap = c.lineJoin = 'round';
    c.translate(550-JAW[0],-JAW[1]);
    mouth(c,drop);
    c.translate(-550,0);
    net(c,bendMesh(mesh,step/STEPS),jawEdges,jawDots);
    c.translate(550,0);
    paint(c,outer(drop),'#ffdc66',3);
    return canvas;
  };
  return (c, show, calm) => {
    const {zoom,x,y} = pose(show,calm);
    c.save();
    c.translate(550+x,330+y);
    c.scale(zoom,zoom);
    c.translate(-550,-330);
    c.drawImage(show.lid ? bare : ready,0,0);
    if (show.lid) {
      c.save();
      c.lineCap = c.lineJoin = 'round';
      c.translate(550,0);
      eyelids(c,show.lid);
      c.restore();
      // Lids sit under the mesh, so a blink needs the mesh as its own layer.
      c.drawImage(still,380,110,340,390,380,110,340,390);
    }
    const step = Math.round(show.opening*STEPS);
    c.drawImage(jaws[step] ??= bake(step),JAW[0],JAW[1]);
    c.restore();
  };
}

// Text is the slowest thing to rasterize, so keep each label as a bitmap until it changes.
const sprites = new Map();
function sprite(key, width, height, draw) {
  if (!sprites.has(key)) {
    if (sprites.size > 30) sprites.clear();
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width);
    canvas.height = Math.ceil(height);
    draw(canvas.getContext('2d'));
    sprites.set(key,canvas);
  }
  return sprites.get(key);
}

export function wrap(text, width, measure, max = 3) {
  const lines = [''];
  for (let word of text.split(/\s+/).filter(Boolean)) {
    while (word) {
      const next = lines.at(-1) ? lines.at(-1)+' '+word : word;
      if (measure(next) <= width) {
        lines[lines.length-1] = next;
        break;
      }
      if (lines.at(-1)) { lines.push(''); continue; }
      const chars = [...word];
      let n = chars.length;
      while (n > 1 && measure(chars.slice(0,n).join('')) > width) n--;
      lines[lines.length-1] = chars.slice(0,n).join('');
      word = chars.slice(n).join('');
      if (word) lines.push('');
    }
  }
  if (lines.length > max) {
    lines.length = max;
    while (lines[max-1] && measure(lines[max-1]+'…') > width) lines[max-1] = [...lines[max-1]].slice(0,-1).join('');
    lines[max-1] += '…';
  }
  return lines;
}

function subtitle(c) {
  c.font = 'bold 46px Arial';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
}
let said, lines;
export function drawSubtitle(c, text) {
  if (!text) return;
  if (text !== said) {
    c.save();
    subtitle(c);
    const measure = s => c.measureText(s).width;
    said = text;
    lines = wrap(text,900,measure);
    // Balance the lines so no single word is left alone.
    for (let width=860; lines.length > 1 && !lines.at(-1).endsWith('…') && width > 300; width-=40) {
      const next = wrap(text,width,measure,9);
      if (next.length > lines.length) break;
      lines = next;
    }
    lines.width = Math.ceil(Math.max(...lines.map(measure)))+56;
    c.restore();
  }
  const w = lines.width, h = lines.length*54+24;
  c.drawImage(sprite('line '+text,w,h,s => {
    s.fillStyle = '#181428d9';
    s.beginPath();
    s.roundRect(0,0,w,h,24);
    s.fill();
    subtitle(s);
    s.fillStyle = '#fff';
    lines.forEach((line,i) => s.fillText(line,w/2,41+i*54));
  }),Math.round(550-w/2),628-h);
}

export function drawPops(c, pops, calm) {
  for (const p of pops) {
    const text = popText(p), k = p.age/POP;
    const label = sprite('pop '+text,330,70,s => {
      s.font = 'bold 42px Arial';
      s.textAlign = 'center';
      s.textBaseline = 'middle';
      s.lineJoin = 'round';
      const fit = Math.min(1,300/s.measureText(text).width);
      s.translate(165,35);
      s.scale(fit,fit);
      s.strokeStyle = '#180f39';
      s.lineWidth = 10;
      s.strokeText(text,0,0);
      s.fillStyle = p.delta > 0 ? '#ffdc66' : '#d3c2ff';
      s.fillText(text,0,0);
    });
    const size = calm ? 1 : 1+.15*Math.max(0,1-p.age/.18);
    c.save();
    c.globalAlpha = Math.max(0,Math.min(1,(1-k)*4));
    c.translate(p.side > 0 ? 925 : 175,430-p.slot*66-(calm ? 0 : 18*(1-(1-k)**2)));
    c.scale(size,size);
    c.drawImage(label,-165,-35);
    c.restore();
  }
}

// The panel redraws ten times a second at most, as often as the history gains a point.
export function scoreMeter() {
  const w = 260, h = 168, panel = document.createElement('canvas'), p = panel.getContext('2d');
  panel.width = w;
  panel.height = h;
  let drawn;
  return (c, history, now, score) => {
    const key = [score,Math.floor(now*10),history.length,history[0]?.score].join();
    if (key !== drawn) meter(p,w,h,history,now,score);
    drawn = key;
    c.drawImage(panel,818,22);
  };
}
function meter(c, w, h, history, now, score) {
  const start = Math.max(0,now-LOOP);
  const px = time => 18+(w-36)*(time-start)/LOOP, py = value => h-14-(h-86)*value/100;
  c.clearRect(0,0,w,h);
  c.fillStyle = '#181428d9';
  c.beginPath();
  c.roundRect(0,0,w,h,24);
  c.fill();
  c.fillStyle = '#fff';
  c.font = 'bold 52px Arial';
  c.fillText(score,18,55);
  const width = c.measureText(score).width;
  c.fillStyle = '#d3c2ff';
  c.font = 'bold 28px Arial';
  c.fillText('/ 100',28+width,55);
  c.fillStyle = '#ffffff40';
  c.fillRect(18,py(50),w-36,2);
  c.beginPath();
  let last = -1;
  for (const {time,score:value} of [...history.filter(p => p.time <= now),{time:now,score}]) {
    if (time-last > .5) c.moveTo(px(time),py(value));
    else c.lineTo(px(time),py(value));
    last = time;
  }
  c.strokeStyle = c.fillStyle = '#ffdc66';
  c.lineWidth = 5;
  c.lineJoin = c.lineCap = 'round';
  c.stroke();
  c.beginPath();
  c.arc(px(now),py(score),7,0,2*Math.PI);
  c.fill();
}
