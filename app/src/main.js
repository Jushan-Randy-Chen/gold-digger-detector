import { initTalk } from './talk.js';
import { STAGE, VIEW } from './view.js';
import { Tracker } from './tracker.js';
import { RULES, Sides, toMotion } from './rules.js';
import { DemoScene } from './scene.js';
import { drawStage, resultBar, drawExport } from './hud.js';
import { loadDetector, detect, videoRect } from './detector.js';
import { Recorder } from './recorder.js';
import { initSelfie } from './selfie.js';

const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const query = new URLSearchParams(location.search);
$('scan').insertAdjacentHTML('beforeend', resultBar('scan'));
const names = ['Rooftop', 'Valet drop-off', 'Bottle service'];
const titles = { approach: 'APPROACH', fast: 'SPEED', right: 'DIRECTION', near: 'DISTANCE', stopped: 'RECENT STOP', alone: 'SPACING' };
const position = { id: 'position', title: 'POSITION', a: 'Left of divider', b: 'Right of divider' };
const rules = [position, ...RULES.map(rule => ({ ...rule, title: titles[rule.id] }))];
const stage = $('stage');
const title = document.querySelector('#scan strong'), verdict = document.querySelector('#scan b');
const ctx = canvas => canvas.getContext('2d');
const surface = size => Object.assign(document.createElement('canvas'), { width: size.w, height: size.h });
const frame = surface(VIEW), output = surface(STAGE), video = $('video');
const tracker = new Tracker(), recorder = new Recorder(output);
const drawer = $('drawer'), divider = $('divider'), viewer = stage.parentElement;
const game = { divider: .5, colors: ['#ffdc66','#bca4ff'], now: 0 };
let scene, index = 0, sides, sample = 0, paused = false, selfie, talk, activeMode;
let token = 0, fileUrl, loading = false, messageTimer, started;
const duration = 20;

function message(text, persistent = false) {
  clearTimeout(messageTimer);
  $('message').textContent = text;
  $('message').hidden = !text;
  if (!persistent) messageTimer = setTimeout(() => $('message').hidden = true, 4000);
}

function configureGroups() {
  const rule = rules.find(r => r.id === $('rule').value);
  game.rule = rule;
  game.position = !$('drag').checked || rule === position;
  sides = game.position ? null : new Sides(rule);
  sides?.update(toMotion(tracker.ready(game.now),game.now),game.now);
  game.showDivider = game.position && $('drag').checked;
  divider.hidden = !game.showDivider;
  $('rule').disabled = !$('drag').checked;
  $('hint').textContent = !$('drag').checked ? 'Use two bracket colors to compare motion or position.' :
    game.colors.map((color,i) => (color === '#ffdc66' ? 'Gold' : 'Lavender') + ' · ' + [rule.a,rule.b][i]).join('\n');
  render();
}

function observe(found, time) {
  tracker.update(found,time);
  sides?.update(toMotion(tracker.ready(time),time),time);
}

function render() {
  const g = game;
  g.small = stage.clientWidth < 650;
  g.targets = [];
  for (const track of tracker.tracks) {
    if (!track.confirmed || g.now-track.seen > .45) continue;
    const box = tracker.predict(track,g.now);
    const motion = sides?.get(track.id);
    if (!g.position && !motion) continue;
    const side = Number(g.position ? box.x+box.w/2 >= g.divider*VIEW.w : motion.side === 'B');
    g.targets.push({box,side:$('drag').checked ? side : 0});
  }
  const n = g.targets.length;
  const status = $('scan').dataset.tracking;
  const heading = status === 'offline' ? 'Tracking unavailable' : status === 'waiting' ? 'Loading tracker…' :
    n === 1 ? '1 person tracked' : n + ' people tracked';
  const line = status === 'offline' ? 'Check your connection and retry.' : status === 'waiting' ? 'Your video stays on this device.' :
    n === 0 ? 'Waiting for someone to enter' : n === 1 ? 'Solo date energy' : n === 2 ? 'Table for two' :
    n < 5 ? 'Double date potential' : 'Champagne crowd';
  if (title.textContent !== heading) title.textContent = heading;
  if (verdict.textContent !== line) verdict.textContent = line;
  drawStage(ctx(stage),frame,g);
  const time = scene ? g.now : video.currentTime;
  $('clock').textContent = pad(Math.floor(time/60))+':'+pad(Math.floor(time)%60);
}

function exportRadar() {
  drawExport(ctx(output),stage,title.textContent,verdict.textContent);
}

function tick(dt) {
  game.now += dt;
  if (scene) {
    scene.step(dt);
    sample += dt;
    if (sample >= 1/15) {
      sample %= 1/15;
      observe(scene.detections(),game.now);
    }
    scene.draw(ctx(frame));
  } else if (video.readyState >= 2) {
    const {x,y,w,h} = videoRect(video);
    ctx(frame).fillStyle = '#060b11';
    ctx(frame).fillRect(0,0,VIEW.w,VIEW.h);
    ctx(frame).drawImage(video,x,y,w,h);
  }
  render();
}

function pause(value) {
  paused = value;
  $('pause').setAttribute('aria-label',value ? 'Resume' : 'Pause');
  $('pause').querySelector('path').setAttribute('d',value ? 'M7 5L18 12L7 19Z' : 'M8 5V19M16 5V19');
  if (!scene && !loading) value ? video.pause() : video.play().catch(() => message('Unable to resume video.'));
}

function resetSource(name) {
  stopRecording();
  token++;
  video.srcObject?.getTracks().forEach(t => t.stop());
  video.pause();
  video.srcObject = null;
  video.removeAttribute('src');
  video.load();
  if (fileUrl) URL.revokeObjectURL(fileUrl);
  fileUrl = null;
  scene = null;
  tracker.reset();
  sample = game.now = 0;
  game.tracking = false;
  $('scan').dataset.tracking = 'waiting';
  $('retryRadar').hidden = true;
  ctx(frame).clearRect(0,0,VIEW.w,VIEW.h);
  $('name').textContent = names.includes(name) ? 'Demo · '+name : name;
  $('cameraQuick').querySelector('span').textContent = name === 'Webcam' ? 'Stop camera' : 'Use webcam';
  for (const b of $('scenes').children) b.setAttribute('aria-pressed',b.dataset.name === name);
  drawer.close();
  message('');
}

function demo(i) {
  index = i;
  resetSource(names[i]);
  $('scan').dataset.tracking = 'demo';
  scene = new DemoScene(Number(query.get('seed')) || 42,i);
  loading = false;
  pause(false);
  for (let n=-29;n<=0;n++) {
    scene.step(1/15);
    observe(scene.detections(),n/15);
  }
  scene.draw(ctx(frame));
  configureGroups();
  stage.animate([{opacity:.25},{opacity:1}],{duration:350});
}

async function useVideo(file) {
  resetSource(file ? 'Local video' : 'Webcam');
  const current = token;
  loading = true;
  configureGroups();
  message(file ? 'Opening local video…' : 'Waiting for camera access…',true);
  try {
    if (file) video.src = fileUrl = URL.createObjectURL(file);
    else {
      const stream = await navigator.mediaDevices.getUserMedia({video:true,audio:false});
      if (current !== token) return stream.getTracks().forEach(t => t.stop());
      video.srcObject = stream;
      stream.getVideoTracks()[0].onended = () => { if (current === token) demo(index); };
    }
    await video.play();
    if (current !== token) return;
    loading = false;
    pause(false);
    tick(0);
    trackVideo();
  } catch {
    if (current !== token) return;
    demo(index);
    message('Source unavailable. Check video format or camera permission.');
  }
}

async function trackVideo() {
  const current = token;
  $('retryRadar').hidden = true;
  $('scan').dataset.tracking = 'waiting';
  message('');
  render();
  let timer;
  try {
    const net = await Promise.race([loadDetector(), new Promise((_,reject) => {
      timer = setTimeout(reject,30000);
    })]);
    clearTimeout(timer);
    if (current !== token) return;
    message('');
    let lastFrame = -1;
    while (current === token) {
      if (!paused && video.readyState >= 2 && video.currentTime !== lastFrame) {
        if (video.currentTime < lastFrame) {
          tracker.reset();
          if (sides) sides = new Sides(game.rule);
        }
        lastFrame = video.currentTime;
        const at = game.now;
        // Reuse the clean view for 4K sources to avoid a full-resolution tensor.
        const found = await detect(net,video.videoWidth > 1920 ? frame : video);
        if (current !== token) return;
        observe(found,Math.max(at,game.now-.15));
        game.tracking = true;
        $('scan').dataset.tracking = 'live';
      }
      await new Promise(resolve => setTimeout(resolve,30));
    }
  } catch {
    if (current !== token) return;
    tracker.reset();
    game.tracking = false;
    $('scan').dataset.tracking = 'offline';
    $('retryRadar').hidden = false;
    render();
    message('Video continues without tracking.');
  } finally { clearTimeout(timer); }
}
$('retryRadar').onclick = trackVideo;

function elapsed() { return (performance.now()-started)/1000; }
function recordingUI(active) {
  document.body.classList.toggle('recording',active);
  $('record').querySelector('span').textContent = active ? 'Stop' : 'Record';
  $('pause').disabled = active;
}
function stopRecording() {
  if (!recorder.active) return;
  recorder.stop();
  recordingUI(false);
}
function record() {
  drawer.close();
  if (recorder.active) return stopRecording();
  if (!Recorder.supported) return message('Canvas recording unavailable in this browser.');
  if (loading) return;
  if (activeMode?.canRecord && !activeMode.canRecord()) return message('Open an interview video or use your webcam and wait for mesh loading to finish.');
  if (!activeMode && !scene && !game.tracking) return message('Wait for the tracker or retry tracking before recording.');
  if (activeMode) {
    activeMode.tick(0,0);
    activeMode.drawExport(ctx(output),0);
  } else {
    pause(false);
    exportRadar();
  }
  started = performance.now();
  try {
    recorder.start();
    recordingUI(true);
  } catch { message('This browser could not start recording.'); }
}

function mode(name) {
  if (!$(name).hidden) return;
  stopRecording();
  activeMode?.stop();
  if (!scene) demo(index);
  for (const [id, button] of [['scan','scanMode'], ['selfie','bioMode'], ['talk','talkMode']]) {
    $(id).hidden = name !== id;
    $(button).setAttribute('aria-pressed', name === id);
  }
  message('');
  if (name === 'talk') activeMode = talk ??= initTalk($('talk'), record);
  else if (name === 'selfie') activeMode = selfie ??= initSelfie($('selfie'), record);
  else {
    activeMode = null;
    render();
  }
}

function palette(lavender) {
  game.colors = lavender ? ['#bca4ff','#ffdc66'] : ['#ffdc66','#bca4ff'];
  $('gold').setAttribute('aria-pressed',!lavender);
  $('lavender').setAttribute('aria-pressed',lavender);
  configureGroups();
}
function move(value) {
  game.divider = Math.max(0,Math.min(1,value));
  divider.style.left = game.divider*100+'%';
  divider.setAttribute('aria-valuenow',Math.round(game.divider*100));
  render();
}
function drag(e) {
  const rect = stage.getBoundingClientRect();
  move((e.clientX-rect.left)/rect.width);
}
divider.onpointerdown = e => { divider.setPointerCapture(e.pointerId); drag(e); };
divider.onpointermove = e => { if (divider.hasPointerCapture(e.pointerId)) drag(e); };
divider.onkeydown = e => {
  if (['ArrowLeft','ArrowRight'].includes(e.key)) {
    e.preventDefault();
    move(game.divider+(e.key === 'ArrowRight' ? .02 : -.02));
  }
};
$('drag').onchange = configureGroups;
$('expand').onclick = () => {
  const big = viewer.classList.toggle('big');
  $('expand').setAttribute('aria-label',big ? 'Exit expanded scan' : 'Expand scan');
  render();
};
$('scanMode').onclick = () => mode('scan');
$('bioMode').onclick = () => mode('selfie');
$('talkMode').onclick = () => mode('talk');
$('controls').onclick = () => drawer.showModal();
drawer.onclick = e => {
  if (e.target !== drawer) return;
  const box = drawer.getBoundingClientRect();
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) drawer.close();
};
names.forEach((name,i) => {
  const b = document.createElement('button');
  b.textContent = name;
  b.dataset.name = name;
  b.onclick = () => demo(i);
  $('scenes').append(b);
});
$('gold').onclick = () => palette(false);
$('lavender').onclick = () => palette(true);
$('openQuick').onclick = () => $('file').click();
$('file').onchange = e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (file) { drawer.close(); useVideo(file); }
};
$('cameraQuick').onclick = () => video.srcObject ? demo(index) : useVideo();
$('pause').onclick = () => pause(!paused);
$('record').onclick = record;
for (const r of rules) $('rule').add(new Option(r.title[0]+r.title.slice(1).toLowerCase(),r.id));
if (rules.some(r => r.id === query.get('rule'))) {
  $('rule').value = query.get('rule');
  $('drag').checked = true;
}
$('rule').onchange = configureGroups;
addEventListener('keydown',e => {
  if (activeMode || drawer.open || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Escape' && viewer.classList.contains('big')) $('expand').click();
});

demo(0);
palette(false);
let last = performance.now();
function loop(time) {
  const dt = Math.max(0,Math.min(.1,(time-last)/1000));
  last = time;
  const seconds = recorder.active ? elapsed() : null;
  if (activeMode) activeMode.tick(dt,seconds);
  else if (!paused && !loading) {
    tick(dt);
  }
  if (recorder.active) {
    if (activeMode) activeMode.drawExport(ctx(output),seconds);
    else exportRadar();
    if (seconds >= duration) stopRecording();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
