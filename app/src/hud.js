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
    </div>
  </div>`;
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
  c.restore();
}

export function drawExport(c,screen,title,verdict) {
  const {w,h} = STAGE;
  c.fillStyle = '#191526';
  c.fillRect(0,0,w,h);
  const width = 750*screen.width/screen.height;
  c.drawImage(screen,(w-width)/2,0,width,750);
  c.fillStyle = '#fff';
  c.font = 'bold 48px Arial';
  c.fillText(title,48,815);
  c.font = '34px Arial';
  c.fillText(verdict,48,866);
  c.textAlign = 'right';
  c.fillText('Gold Digger Detector',w-48,815);
  c.fillStyle = '#ded3ff';
  c.fillText('Parody / Simulated',w-48,866);
  c.textAlign = 'left';
}
