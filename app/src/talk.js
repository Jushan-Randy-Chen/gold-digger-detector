import { loadMesh, faceInFrame, faceMetrics, meshTimestamp, releaseMetrics } from './face-mesh.js';
import { surface, overlay } from './selfie.js';
import { resultBar, drawExport } from './hud.js';
import { liveScore, talkScore, talkShow, demoPops, showHistory, linePoints, newPoints, LOOP, POP, POSTER } from './talk-timing.js';
import { demoPortrait, drawSubtitle, drawPops, scoreMeter } from './talk-demo.js';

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

export function initTalk(root, onRecord, load = loadMesh) {
  root.innerHTML = `
    <div class="viewer">
      <canvas class="sf-stage" width="1100" height="650" aria-label="Talking portrait or video with a face mesh, subtitles and a parody score"></canvas>
      <span class="source" style="backdrop-filter:none">Demo portrait</span>
      <button class="play"><svg viewBox="0 0 24 24" aria-hidden="true"><path stroke-width="3"/></svg><span>Play demo</span></button>
    </div>
    ${resultBar('talk')}
    <input type="file" accept="video/*" hidden>
    <button class="mesh" hidden>Retry tracking</button>
    <div class="sf-note" role="status"></div>
    <details><summary>Details</summary>
      <p class="counts"></p>
      <p>Blinks, mouth movements, head turns and caption jokes move the parody score. Your caption becomes the subtitle.</p>
      <label for="talk-caption">Fictional caption (optional)</label>
      <textarea id="talk-caption" spellcheck="false" rows="2" maxlength="500" placeholder="Our first date has a vesting cliff."></textarea>
    </details>`;
  const $ = selector => root.querySelector(selector);
  const screen = $('.sf-stage'), c = screen.getContext('2d',{alpha:false}), frame = surface(), f = frame.getContext('2d');
  const drawDemo = demoPortrait(), drawMeter = scoreMeter();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const video = document.createElement('video');
  video.muted = video.loop = video.playsInline = true;
  const shot = document.createElement('canvas');
  const samples = [], history = [], pops = [];
  // Pops age on their own clock, so typing still gets feedback while the demo is paused.
  let paused = calm.matches, poster = paused, clock = 0, drawn;
  let opening = false, recording = false, jokes = [], shown = {};
  let offline, time, points, measured, lastFrame, mesh, pending, url, sourceId = 0, meshId = 0;
  let lastTimestamp = -1;
  const note = text => $('.sf-note').textContent = text;
  const rec = $('.sf-rec');
  const sourceButtons = root.querySelectorAll('.tools button:not(.sf-rec),.mesh,.play');
  rec.onclick = onRecord;
  function releaseFace() {
    points = null;
    measured = releaseMetrics(measured);
  }
  function resetClock() {
    time = 0;
    jokes = [];
    samples.length = history.length = pops.length = 0;
  }
  // With reduced motion the demo waits on its best frame.
  function rewind() {
    resetClock();
    poster = paused;
    if (paused) time = POSTER;
  }
  function playButton() {
    const play = $('.play'), left = 'clamp(10px,2vw,20px)';
    play.style.cssText = `position:absolute;backdrop-filter:none;left:${left};top:calc(${left} + 40px);` +
      (paused ? 'width:auto;padding:0 13px;gap:6px;font-size:clamp(13px,1.2vw,15px);border-radius:24px;background:#673cdb' : '');
    play.setAttribute('aria-label',paused ? 'Play demo' : 'Pause demo');
    $('.play span').hidden = !paused;
    $('.play path').setAttribute('d',paused ? 'M7 5L18 12L7 19Z' : 'M8 5V19M16 5V19');
  }
  $('.play').onclick = () => {
    paused = !paused;
    if (poster) resetClock();
    poster = false;
    playButton();
  };
  calm.onchange = () => {
    paused = calm.matches;
    if (isDemo() && !recording) rewind();
    playButton();
  };
  // Movement points go with the face. Caption points stay with the caption.
  function dropMoves() {
    for (let i=pops.length;i--;) if (pops[i].side < 0) pops.splice(i,1);
  }
  function pop(point, side) {
    // Rapid mouth movements build one combo instead of a wall of labels.
    const combo = side < 0 && pops.findLast(p => p.label === point.label && clock-p.born < .7 && clock-p.first < 2);
    if (combo) {
      combo.delta += point.delta;
      combo.born = clock;
      return;
    }
    const taken = pops.filter(p => p.side === side).map(p => p.slot);
    const slot = [0,1,2,3].find(i => !taken.includes(i));
    if (slot !== undefined) pops.push({...point,side,slot,born:clock,first:clock});
  }
  function clearSource() {
    sourceId++;
    opening = false;
    video.pause();
    video.srcObject?.getTracks().forEach(t => t.stop());
    video.srcObject = null;
    video.removeAttribute('src');
    video.load();
    if (url) URL.revokeObjectURL(url);
    url = null;
    $('.webcam span').textContent = 'Use webcam';
    releaseFace();
    paused = calm.matches;
    rewind();
    playButton();
    lastFrame = -1;
    measured = {blinks:0, moves:0};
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
    opening = true;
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
      opening = false;
      resetClock();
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
      const loaded = await load(() => id === meshId);
      if (id !== meshId) return loaded?.detector.close();
      clearTimeout(pending);
      pending = null;
      mesh = loaded;
      lastFrame = -1;
      note('');
    } catch {
      if (id === meshId) fallback();
    }
  }

  function hasVideo() {
    return Boolean(video.readyState >= 2 && (url || video.srcObject));
  }

  const isDemo = () => opening || !(url || video.srcObject);
  const canRecord = () => !opening && !pending && (isDemo() || hasVideo());

  function readFace(rect) {
    const before = measured;
    try {
      lastTimestamp = meshTimestamp(lastTimestamp,performance.now());
      points = faceInFrame(mesh.detector,shot,rect,lastTimestamp);
    } catch { return fallback(); }
    if (!points) return;
    measured = faceMetrics(points,measured);
    samples.push({...measured,time});
    if (measured.blinks > before.blinks) pop({label:'vesting blink',delta:6},-1);
    if (measured.moves > before.moves) pop({label:'pitch tempo',delta:3},-1);
  }

  // One snapshot feeds the model and the stage, so the mesh always matches the picture under it.
  function readVideo() {
    const scale = Math.min(1100/video.videoWidth,650/video.videoHeight);
    const w = Math.round(video.videoWidth*scale), h = Math.round(video.videoHeight*scale);
    const rect = {x:(1100-w)/2,y:(650-h)/2,w,h};
    if (shot.width !== w || shot.height !== h) Object.assign(shot,{width:w,height:h});
    shot.getContext('2d').drawImage(video,0,0,w,h);
    f.fillStyle = '#10192b';
    f.fillRect(0,0,1100,650);
    f.drawImage(shot,rect.x,rect.y);
    if (video.seeking) return;
    lastFrame = video.currentTime;
    if (mesh) readFace(rect);
  }

  function drawVideo() {
    if (video.currentTime !== lastFrame) readVideo();
    if (points) {
      overlay(c,frame,points,mesh.edges);
      highlight(c,points,'#ffdc66');
    } else {
      releaseFace();
      if (!video.seeking) dropMoves();
      c.drawImage(frame,0,0);
    }
  }

  function tick(dt, seconds) {
    const demo = isDemo(), playing = !demo && hasVideo();
    if (demo && seconds != null) {
      if (!recording) resetClock();
      // Hold the punchline if the recorder runs a frame past the loop.
      time = Math.min(seconds,LOOP-.01);
    } else {
      if (demo && recording && paused) rewind();
      if (!demo || !paused) time += dt;
    }
    clock += dt;
    recording = seconds != null;
    const caption = $('#talk-caption').value.trim();
    const show = demo && talkShow(time);
    const typed = linePoints(caption);
    for (const point of newPoints(jokes,typed)) pop(point,1);
    jokes = typed;
    for (let i=pops.length;i--;) if (clock-pops[i].born >= POP) pops.splice(i,1);
    // A paused demo is a still picture, so paint it once.
    const still = demo && paused && !recording && !pops.length && time+caption;
    const fresh = !still || still !== drawn;
    drawn = still;
    if (playing) drawVideo();
    else if (!demo) {
      releaseFace();
      c.drawImage(frame,0,0);
    } else if (fresh) drawDemo(c,show,calm.matches);

    const result = !demo ? liveScore(samples,time,caption) : caption ? talkScore(show.t,caption) : show;
    const scored = demo || points || caption;
    if (scored && time-(history.at(-1)?.time ?? -1) >= .1) history.push({time,score:result.score});
    while (history.length && history[0].time < time-LOOP) history.shift();
    while (samples.length && samples[0].time < time-8) samples.shift();
    if (fresh) {
      const scripted = demo && !caption;
      drawSubtitle(c,caption || show.line);
      drawPops(c,[...demo ? demoPops(time,scripted) : [], ...pops.map(p => ({...p,age:clock-p.born}))],calm.matches);
      if (scored) drawMeter(c,scripted ? showHistory : history,scripted ? show.t : time,result.score);
    }

    const {blinks,moves} = demo ? show : measured;
    root.dataset.blinks = blinks;
    root.dataset.moves = moves;
    root.dataset.tracking = demo ? 'demo' : points ? 'live' : offline ? 'offline' : 'waiting';
    rec.disabled = !recording && !canRecord();
    const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
    // A moving score changes several times a second, too often to announce. Status messages still are.
    const live = demo || points ? 'off' : 'polite', panel = $('.result');
    if (panel.getAttribute('aria-live') !== live) panel.setAttribute('aria-live',live);
    $('.play').hidden = !demo;
    set($('.source'), demo ? 'Demo portrait' : url ? 'Local video' : 'Webcam');
    set($('strong'), scored ? result.score + ' / 100' : offline ? 'Tracking unavailable' : 'Looking for a face');
    set($('.result b'), scored ? result.verdict.toLowerCase().replace(/^./,s=>s.toUpperCase()) :
      offline ? 'Video only' : 'Keep one face in view');
    set($('.counts'), 'Blinks · '+blinks+'   /   Mouth movements · '+moves);
    set($('.sf-rec span'),recording ? 'Stop' : 'Record');
    for (const button of sourceButtons) button.disabled = recording;
    shown = {scripted:demo && !caption,scored,score:result.score,verdict:$('.result b').textContent};
  }

  function shareText() {
    const peak = Math.max(...showHistory.map(p => p.score));
    return shown.scripted ? `“You’re my liquidity event!” hit ${peak}/100 on the Gold Digger Detector. Then came “can we split the bill?” (Parody)` :
      shown.scored ? `My pitch scored ${shown.score}/100 on the Gold Digger Detector. Verdict: ${shown.verdict}. (Parody)` :
      'I pitched the Gold Digger Detector. It is still doing due diligence. (Parody)';
  }

  function exportTalk(ctx) {
    drawExport(ctx,screen,$('strong').textContent,$('.result b').textContent);
  }
  stop();
  return {tick, drawExport:exportTalk, stop, canRecord, shareText};
}
