import { VIEW, STAGE } from './view.js';

export function resultBar(mode) {
  const radar = mode === 'scan', photo = mode === 'selfie';
  return `<div class="result-bar">
    <div class="result" role="status">
      <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M20 8Q22 24 37 26Q22 28 20 44Q18 28 3 26Q18 24 20 8Z"/><path d="M37 2Q38 10 45 11Q38 12 37 20Q36 12 29 11Q36 10 37 2Z"/></svg>
      <div><strong></strong><b></b></div>
    </div>
    <div class="tools">
      <button class="sf-file" ${radar?'id="openQuick"':''}><svg viewBox="0 0 24 24"><path d="M3 18V6q0-2 2-2h5l3 3h6q2 0 2 2v9q0 2-2 2H5q-2 0-2-2ZM3 10h18"/></svg>Open ${photo?'photo':'video'}</button>
      <button class="webcam" ${radar?'id="cameraQuick"':''}><svg viewBox="0 0 24 24"><rect x="2" y="6" width="14" height="12" rx="3"/><path d="m16 10 6-3v10l-6-3"/></svg><span>Use webcam</span></button>
      <button class="sf-rec" ${radar?'id="record"':''}><span>Record</span></button>
      <button class="share"><svg viewBox="0 0 24 24"><path d="M12 15V3m-5 5 5-5 5 5M5 13v6q0 2 2 2h10q2 0 2-2v-6"/></svg>Share</button>
    </div>
  </div>`;
}

/** Heading and line under the radar. Jokes are for the drawn demo guests only, never for real people. */
export function radarResult(status,n) {
  if (status === 'offline') return ['Tracking unavailable','Check your connection and retry.'];
  if (status === 'failed') return ['Tracking unavailable','The tracker did not start on this device.'];
  if (status === 'starting') return ['Starting tracker…','The picture may pause for a moment.'];
  if (status === 'waiting') return ['Loading tracker…','Your video stays on this device.'];
  const demo = status === 'demo';
  return [n === 1 ? '1 person tracked' : n+' people tracked',
    n === 0 ? 'Waiting for someone to enter' : n === 1 ? demo ? 'Solo date energy' : 'Quiet right now' :
    n === 2 && demo ? 'Table for two' : n < 5 ? demo ? 'Double date potential' : 'Light foot traffic' :
    demo ? 'Champagne crowd' : 'Heavy foot traffic'];
}
export const radarShareText = (heading,line) => `${heading}. ${line}. My radar judges walking, not people. (Parody)`;

const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
const overlap = (a,b,gap) => a.x < b.x+b.w+gap && b.x < a.x+a.w+gap && a.y < b.y+b.h+gap && b.y < a.y+a.h+gap;
const head = ({x,y,w,h}) => ({x:x+w*.2,y,w:w*.6,h:h*.2});

/** Finds a free spot per tag: above, below, or low on the box. Crowded tags are dropped.
 *  When `area` (the video) leaves wide side bars, tags go there instead of over people.
 *  `slots` (id -> spot) keeps tags where they were on the previous frame. */
export function placeTags(targets,{width,top,bottom,limit,area,slots = new Map()}) {
  if (area?.x > 0) limit = Math.min(limit,4);
  const placed = [], order = [...targets].sort((a,b) => slots.has(b.id)-slots.has(a.id) || a.id-b.id);
  for (const {id,box,w,h} of order) {
    const middle = clamp(box.x+(box.w-w)/2,8,width-w-8), spots = {};
    if (area?.x > w+20) {
      const sides = {left:area.x-w-12,right:area.x+area.w+12};
      // The nearer side only, so pointer lines stay short. Near the middle a tag stays where it was.
      const off = (box.x+box.w/2-width/2)/area.w, was = slots.get(id)?.startsWith('left') ? 'left' : 'right';
      const side = Math.abs(off) < .12 && slots.has(id) ? was : off < 0 ? 'left' : 'right';
      for (const n of [0,1,-1]) spots[side+n] = [sides[side],box.y+n*(h+16)];
    } else {
      spots.above = [middle,box.y-h-9];
      spots.below = [middle,box.y+box.h+9];
      spots.inside = [middle,Math.min(box.y+box.h,bottom)-h-9];
    }
    const old = slots.get(id), gap = old ? 2 : 14;
    slots.delete(id);
    if (placed.length >= limit) continue;
    for (const slot of new Set([old in spots ? old : Object.keys(spots)[0],...Object.keys(spots)])) {
      const spot = {id,slot,x:spots[slot][0],y:spots[slot][1],w,h};
      if (spot.y < top || spot.y+h > bottom || placed.some(p => overlap(spot,p,gap)) ||
        targets.some(t => t.id !== id && overlap(spot,head(t.box),0))) continue;
      slots.set(id,slot);
      placed.push(spot);
      break;
    }
  }
  const live = new Set(targets.map(t => t.id));
  for (const id of slots.keys()) if (!live.has(id)) slots.delete(id);
  return placed;
}

function drawTags(c,g) {
  const {size,top,bottom,limit,area,slots} = g.tags;
  c.font = `bold ${size}px Arial`;
  c.textBaseline = 'middle';
  const byId = new Map(g.targets.map(t => [t.id,t]));
  const list = g.targets.filter(t => t.tag).map(t => ({id:t.id,box:t.box,w:c.measureText(t.tag).width+size*1.1,h:size*1.65}));
  for (const {id,x,y,w,h} of placeTags(list,{width:VIEW.w,top,bottom,limit,area,slots})) {
    const {box,side} = byId.get(id);
    c.fillStyle = c.strokeStyle = g.colors[side];
    if (x+w < box.x || x > box.x+box.w) {
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x < box.x ? x+w : x,y+h/2);
      c.lineTo(x < box.x ? box.x : box.x+box.w,box.y+box.h*.2);
      c.stroke();
    }
    c.beginPath();
    c.roundRect(x,y,w,h,h/2);
    c.fill();
    c.fillStyle = '#211e30';
    c.fillText(byId.get(id).tag,x+size*.55,y+h*.53);
  }
}

export function drawStage(c,frame,g) {
  c.save();
  c.scale(c.canvas.width/VIEW.w,c.canvas.height/VIEW.h);
  c.drawImage(frame,0,0);
  if (g.showDivider) {
    c.fillStyle = '#ffffffaa';
    for(let y=0;y<VIEW.h;y+=17) c.fillRect(g.divider*VIEW.w,y,2,8);
  }
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.shadowColor = '#180f39aa';
  c.shadowBlur = 4;
  for (const {box:{x,y,w,h},side} of g.targets) {
    const n = Math.min(19,w*.28);
    c.beginPath();
    for (const [u,v,s,b] of [[x,y,1,1],[x+w,y,-1,1],[x+w,y+h,-1,-1],[x,y+h,1,-1]]) {
      c.moveTo(u+s*n,v); c.lineTo(u,v); c.lineTo(u,v+b*n);
    }
    c.strokeStyle = g.colors[side];
    c.lineWidth = g.small ? 5 : 3;
    c.stroke();
  }
  c.shadowBlur = 0;
  if (g.tags) drawTags(c,g);
  c.restore();
}

function fit(c,text,x,y,size,width,weight = 'bold') {
  c.font = `${weight} ${size}px Arial`;
  const wide = c.measureText(text).width;
  if (wide > width) c.font = `${weight} ${Math.floor(size*width/wide)}px Arial`;
  c.fillText(text,x,y);
}

function gem(c,x,y,scale) {
  c.save();
  c.translate(x,y);
  c.scale(scale,scale);
  for (const [color,d] of [['#7143ed','M2 15 10 5H30L38 15 20 36Z'],['#af92ff','M2 15 10 5 15 15 20 36Z'],['#4921ac','M38 15 20 36 26 15Z'],
    ['#d5c4ff','M10 5H30L26 15 20 5 15 15Z'],['#925fff','M15 15 20 5 26 15Z'],['#f7b52e','M36 0Q37 8 44 9Q37 10 36 18Q35 10 28 9Q35 8 36 0Z']]) {
    c.fillStyle = color;
    c.fill(new Path2D(d));
  }
  c.restore();
}

function pill(c,text,x,y,size) {
  c.font = `bold ${size}px Arial`;
  c.textBaseline = 'middle';
  const w = c.measureText(text).width+size*1.3, h = size*1.7;
  c.fillStyle = '#673cdb';
  c.beginPath();
  c.roundRect(x-w,y,w,h,h/2);
  c.fill();
  c.fillStyle = '#fff';
  c.fillText(text,x-w+size*.65,y+h*.53);
  c.textBaseline = 'alphabetic';
}

let blur;
export function drawExport(c,screen,title,verdict) {
  const {w,h} = STAGE, tall = 690, scale = tall/screen.height, wide = screen.width*scale, left = (w-wide)/2;
  c.save();
  c.fillStyle = '#191526';
  c.fillRect(0,0,w,h);
  blur ??= Object.assign(document.createElement('canvas'),{width:16,height:9});
  blur.getContext('2d').drawImage(screen,0,0,16,9);
  c.globalAlpha = .5;
  c.drawImage(blur,0,0,w,h);
  c.globalAlpha = 1;
  const shade = c.createLinearGradient(0,300,0,tall);
  shade.addColorStop(0,'#19152600');
  shade.addColorStop(1,'#191526');
  c.fillStyle = shade;
  c.fillRect(0,300,w,h-300);
  c.save();
  c.beginPath();
  c.roundRect(left,0,wide,tall,[0,0,28,28]);
  c.clip();
  c.drawImage(screen,left,0,wide,tall);
  c.restore();
  c.fillStyle = '#fff';
  fit(c,title,48,802,108,w-560);
  c.fillStyle = '#ffdc66';
  fit(c,verdict,50,868,54,w-100);
  c.fillStyle = '#fff';
  c.font = 'bold 36px Arial';
  c.fillText('Gold Digger Detector',w-48-c.measureText('Gold Digger Detector').width,744);
  gem(c,w-474,711,1.05);
  pill(c,'Parody / Simulated',w-48,762,34);
  c.restore();
}

export const REPO = 'github.com/Jushan-Randy-Chen/gold-digger-detector';

/** Closing frame of a full clip. `fade` runs from 0 to 1. */
export function drawEndCard(c,title,verdict,fade = 1) {
  const {w,h} = STAGE, bg = c.createRadialGradient(w/2,340,60,w/2,h/2,1000);
  bg.addColorStop(0,'#4a2a9c');
  bg.addColorStop(1,'#191526');
  c.save();
  c.globalAlpha = clamp(fade,0,1);
  c.fillStyle = bg;
  c.fillRect(0,0,w,h);
  gem(c,w/2-66,64,3.2);
  c.textAlign = 'center';
  c.fillStyle = '#fff';
  fit(c,title,w/2,400,210,w-160);
  c.fillStyle = '#ffdc66';
  fit(c,verdict,w/2,506,76,w-160);
  c.fillStyle = '#e9e0ff';
  fit(c,REPO,w/2,680,54,w-160);
  c.textAlign = 'left';
  c.font = 'bold 40px Arial';
  pill(c,'Parody / Simulated',w/2+c.measureText('Parody / Simulated').width/2+26,764,40);
  c.restore();
}
