import { loadMesh, faceMetrics, meshTimestamp, releaseMetrics } from './face-mesh.js';
import { surface, overlay, portrait, simulatedMesh } from './selfie.js';
import { resultBar, drawExport } from './hud.js';
import { liveScore } from './talk-timing.js';

const lips = [61,185,40,39,37,0,267,269,270,409,291,375,321,405,314,17,84,181,91,146];

function highlight(c, points, color) {
  c.beginPath();
  for (const id of lips) {
    const {x,y} = points[id];
    c.lineTo(x,y);
  }
  c.closePath();
  c.lineWidth = 3;
  c.strokeStyle = color;
  c.stroke();
}

export function initTalk(root, onRecord) {
  root.innerHTML = `
    <div class="viewer">
      <canvas class="sf-stage" width="1100" height="650" aria-label="Video with a face mesh and mouth outline"></canvas>
      <span class="source">Demo portrait</span>
    </div>
    ${resultBar('talk')}
    <input type="file" accept="video/*" hidden>
    <button class="mesh" hidden>Retry tracking</button>
    <div class="sf-note" role="status"></div>
    <details><summary>Details</summary>
      <p class="counts"></p>
      <p>Blinks, mouth movements, head turns and caption jokes add points to the parody score.</p>
      <label for="talk-caption">Fictional caption (optional)</label>
      <textarea id="talk-caption" spellcheck="false" rows="2" maxlength="500" placeholder="Our first date has a vesting cliff."></textarea>
    </details>`;
  const $ = selector => root.querySelector(selector);
  const screen = $('.sf-stage'), c = screen.getContext('2d'), frame = surface(), f = frame.getContext('2d');
  const preview = surface();
  overlay(preview.getContext('2d'),portrait(2),simulatedMesh());
  const video = document.createElement('video');
  video.muted = video.loop = video.playsInline = true;
  const samples = [];
  let offline, time, points, measured, lastFrame, mesh, pending, url, sourceId = 0, meshId = 0;
  let lastTimestamp = -1;
  const note = text => $('.sf-note').textContent = text;
  const rec = $('.sf-rec');
  const sourceButtons = root.querySelectorAll('.tools button:not(.sf-rec),.mesh');
  rec.onclick = onRecord;
  function releaseFace() {
    points = null;
    measured = releaseMetrics(measured);
  }
  function clearSource() {
    sourceId++;
    video.pause();
    video.srcObject?.getTracks().forEach(t => t.stop());
    video.srcObject = null;
    video.removeAttribute('src');
    video.load();
    if (url) URL.revokeObjectURL(url);
    url = null;
    $('.webcam span').textContent = 'Use webcam';
    releaseFace();
    time = 0;
    lastFrame = -1;
    measured = {blinks:0, moves:0};
    samples.length = 0;
  }
  function disableMesh() {
    meshId++;
    clearTimeout(pending);
    pending = null;
    mesh?.detector.close();
    mesh = points = null;
    $('.mesh').hidden = true;
    offline = false;
  }
  function stop() {
    clearSource();
    disableMesh();
    note('');
  }
  async function startVideo(file) {
    stop();
    const id = sourceId;
    note(file ? 'Opening local video…' : 'Waiting for camera permission…');
    try {
      if (file) video.src = url = URL.createObjectURL(file);
      else {
        const stream = await navigator.mediaDevices.getUserMedia({video:true, audio:false});
        if (id !== sourceId) return stream.getTracks().forEach(track => track.stop());
        video.srcObject = stream;
        stream.getVideoTracks()[0].onended = () => { if (id === sourceId) stop(); };
        $('.webcam span').textContent = 'Stop camera';
      }
      await video.play();
      if (id !== sourceId) return;
      enableMesh();
    } catch {
      if (id !== sourceId) return;
      stop();
      note('Source unavailable. Check video format or camera permission.');
    }
  }

  $('.webcam').onclick = () => video.srcObject ? stop() : startVideo();
  $('.sf-file').onclick = () => $('input').click();
  $('input').onchange = e => {
    const file = e.target.files[0];
    if (file) startVideo(file);
    e.target.value = '';
  };
  video.onseeking = () => {
    releaseFace();
    lastFrame = -1;
  };
  function fallback() {
    disableMesh();
    offline = true;
    $('.mesh').hidden = false;
    note('Tracking unavailable. Check your connection and retry.');
  }
  $('.mesh').onclick = enableMesh;
  async function enableMesh() {
    disableMesh();
    const id = meshId;
    note('Loading face tracking…');
    pending = setTimeout(fallback, 25000);
    try {
      const loaded = await loadMesh(() => id === meshId);
      if (id !== meshId) return loaded?.detector.close();
      clearTimeout(pending);
      pending = null;
      mesh = loaded;
      note('');
    } catch {
      if (id === meshId) fallback();
    }
  }

  function hasVideo() {
    return Boolean(video.readyState >= 2 && (url || video.srcObject));
  }

  function tick(dt, seconds) {
    time += dt;
    const playing = hasVideo();
    if (playing) {
      const scale = Math.min(1100/video.videoWidth,650/video.videoHeight);
      const w = video.videoWidth * scale, h = video.videoHeight * scale;
      f.fillStyle = '#10192b';
      f.fillRect(0,0,1100,650);
      f.drawImage(video,(1100-w)/2,(650-h)/2,w,h);
      if (mesh && !video.seeking && video.currentTime !== lastFrame) {
        lastFrame = video.currentTime;
        try {
          lastTimestamp = meshTimestamp(lastTimestamp,performance.now());
          // Inference sees the letterboxed canvas, so normalized points already include padding.
          const face = mesh.detector.detectForVideo(frame,lastTimestamp).faceLandmarks[0];
          points = face?.length >= 478 ? face.map(p => ({x:p.x*1100,y:p.y*650})) : null;
          if (points) {
            measured = faceMetrics(points,measured);
            samples.push({...measured,time});
          }
        } catch { fallback(); }
      }
    }
    if (playing && points) {
      overlay(c,frame,points,mesh.edges);
      highlight(c,points,'#ffdc66');
    } else {
      releaseFace();
      c.drawImage(playing ? frame : preview,0,0);
    }
    const caption = $('#talk-caption').value;
    const result = liveScore(samples,time,caption);
    root.dataset.blinks = measured.blinks;
    root.dataset.moves = measured.moves;
    root.dataset.tracking = points ? 'live' : offline ? 'offline' : 'waiting';
    while (samples.length && samples[0].time < time-8) samples.shift();
    rec.disabled = seconds == null && (!playing || Boolean(pending));
    const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
    const scored = points || caption.trim();
    set($('.source'), !playing ? 'Demo portrait' : url ? 'Local video' : 'Webcam');
    set($('strong'), scored ? result.score + ' / 100' : playing ? offline ? 'Tracking unavailable' : 'Looking for a face' : 'Ready to talk');
    set($('.result b'), scored ? result.verdict.toLowerCase().replace(/^./,s=>s.toUpperCase()) :
      playing ? offline ? 'Video only' : 'Keep one face in view' : 'Open a video or use your webcam');
    set($('.counts'), 'Blinks · '+measured.blinks+'   /   Mouth movements · '+measured.moves);
    set($('.sf-rec span'),seconds == null ? 'Record' : 'Stop');
    for (const button of sourceButtons) button.disabled = seconds != null;
  }

  function exportTalk(ctx) {
    drawExport(ctx,screen,$('strong').textContent,$('.result b').textContent);
  }
  stop();
  return {tick, drawExport:exportTalk, stop, canRecord:() => hasVideo() && !pending};
}
