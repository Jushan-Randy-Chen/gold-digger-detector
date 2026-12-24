import { initTalk } from './talk.js';
import { STAGE, VIEW, fitRect, frameStep } from './view.js';
import { Tracker, SteadyCount } from './tracker.js';
import { RULES, Sides, Tags, toMotion } from './rules.js';
import { DemoScene } from './scene.js';
import { drawStage, resultBar, drawExport, drawEndCard, radarResult, radarShareText } from './hud.js';
import { loadDetector, detect, videoRect } from './detector.js';
import { Recorder, cardStart } from './recorder.js';
import { initSelfie } from './selfie.js';
import { openShare } from './share.js';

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
const frame = surface(VIEW), output = surface(STAGE), clip = surface(STAGE), video = $('video');
const tracker = new Tracker(), recorder = new Recorder(output,{
  onsaved: (type,audio) => { recordingUI(false); message(type === 'mp4' ? audio === 'opus' ? 'Clip saved as MP4 with Opus sound. X may want AAC, so check it there.' : 'Clip saved as MP4, ready for X.' : 'Clip saved as WebM. X only takes MP4, so convert it first.'); },
  onempty: () => message('That was too short to save.'),
  onerror: () => { recordingUI(false); message('Recording failed. Press Record to try again.'); },
});
const drawer = $('drawer'), divider = $('divider'), viewer = stage.parentElement;
const game = { divider: .5, colors: ['#ffdc66','#bca4ff'], now: 0 };
let scene, index = 0, sides, tags = new Tags(), count = new SteadyCount(), sample = 0, paused = false, selfie, talk, activeMode, section = 'scan', ending;
let last = performance.now();
let token = 0, fileUrl, loading = false, camera = false, messageTimer, started, card, arming = false;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const duration = 20, outro = 2.5;
const slots = new Map(), clipSlots = new Map();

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
  const motions = toMotion(tracker.ready(time),time);
  sides?.update(motions,time);
  tags.update(motions,time,tracker.tracks.map(t => t.id));
}

function render() {
  const g = game;
  const view = fitRect(stage.clientWidth,stage.clientHeight);
  g.small = view.w < 650;
  g.targets = [];
  for (const track of tracker.tracks) {
    if (!track.confirmed || !tracker.fresh(track,g.now)) continue;
    const box = tracker.predict(track,g.now);
    const motion = sides?.get(track.id);
    if (!g.position && !motion) continue;
    const side = Number(g.position ? box.x+box.w/2 >= g.divider*VIEW.w : motion.side === 'B');
    g.targets.push({id:track.id,box,tag:tags.get(track.id),side:$('drag').checked ? side : 0});
  }
  const [heading,line] = radarResult(game.fault || $('scan').dataset.tracking,count.update(g.targets.length,g.now));
  if (title.textContent !== heading) title.textContent = heading;
  if (verdict.textContent !== line) verdict.textContent = line;
  const px = VIEW.w/(view.w || VIEW.w); // view units per CSS pixel
  const width = Math.min(1650,Math.round(view.w*devicePixelRatio));
  if (width && stage.width !== width) {
    stage.width = width;
    stage.height = Math.round(width*VIEW.h/VIEW.w);
  }
  if (view.w) divider.style.left = (view.x+g.divider*view.w)/stage.clientWidth*100+'%';
  g.tags = {size:(g.small ? 12 : 14)*px,top:(g.small ? 44 : 62)*px,bottom:VIEW.h-(g.small ? 44 : 60)*px,limit:g.small ? 4 : 8,area:videoArea(),slots};
  drawStage(ctx(stage),frame,g);
  const time = scene ? g.now : video.currentTime, clock = pad(Math.floor(time/60))+':'+pad(Math.floor(time)%60);
  if ($('clock').textContent !== clock) $('clock').textContent = clock;
}

function videoArea() { return !scene && video.videoWidth ? videoRect(video) : null; }

function exportRadar(c) {
  drawStage(ctx(clip),frame,{...game,small:true,tags:{size:28,top:12,bottom:VIEW.h-12,limit:5,area:videoArea(),slots:clipSlots}});
  drawExport(c,clip,title.textContent,verdict.textContent);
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
  tags = new Tags();
  count = new SteadyCount();
  sample = game.now = 0;
  game.tracking = false;
  game.fault = null;
  $('scan').dataset.tracking = 'waiting';
  $('retryRadar').hidden = true;
  ctx(frame).clearRect(0,0,VIEW.w,VIEW.h);
  $('name').textContent = names.includes(name) ? 'Demo · '+name : name;
  camera = name === 'Webcam';
  cameraLabel(camera ? 'Cancel' : 'Use webcam');
  for (const b of $('scenes').children) b.setAttribute('aria-pressed',b.dataset.name === name);
  drawer.close();
  message('');
}

function cameraLabel(text) { $('cameraQuick').querySelector('span').textContent = text; }

function demo(i) {
  index = i;
  resetSource(names[i]);
  $('scan').dataset.tracking = 'demo';
  scene = new DemoScene(Number(query.get('seed')) || 42,i);
  loading = false;
  pause(still.matches);
  for (let n=-29;n<=0;n++) {
    scene.step(1/15);
    observe(scene.detections(),n/15);
  }
  scene.draw(ctx(frame));
  configureGroups();
  if (!still.matches) stage.animate([{opacity:.25},{opacity:1}],{duration:350});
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
    if (camera) cameraLabel('Stop camera');
    pause(false);
    tick(0);
    trackVideo();
  } catch {
    if (current !== token) return;
    demo(index);
    message('Source unavailable. Check video format or camera permission.');
  }
}

// Resolves after the browser has drawn, so a notice shows before a freeze. Hidden tabs do not draw.
const painted = () => new Promise(ok => { requestAnimationFrame(() => setTimeout(ok)); setTimeout(ok,300); });

// The video plays on between our frames, so read its time from the real clock.
function videoNow() { return game.now+frameStep(performance.now()-last,true); }

async function trackVideo() {
  const current = token;
  $('retryRadar').hidden = true;
  $('scan').dataset.tracking = 'waiting';
  game.fault = null;
  message('');
  render();
  try {
    const net = await loadDetector(() => {
      if (current !== token) return;
      $('scan').dataset.tracking = 'starting';
      render();
      return painted();
    });
    if (current !== token) return;
    message('');
    let lastFrame = -1;
    while (current === token) {
      if (!paused && video.readyState >= 2 && video.currentTime !== lastFrame) {
        if (video.currentTime < lastFrame) {
          tracker.rewind(videoNow());
        }
        lastFrame = video.currentTime;
        const at = videoNow();
        const found = await detect(net,video);
        if (current !== token) return;
        observe(found,at);
        game.tracking = true;
        $('scan').dataset.tracking = 'live';
      }
      await new Promise(resolve => setTimeout(resolve,30));
    }
  } catch (error) {
    if (current !== token) return;
    game.fault = error?.phase === 'download' ? null : 'failed';
    tracker.reset();
    game.tracking = false;
    $('scan').dataset.tracking = 'offline';
    $('retryRadar').hidden = false;
    render();
    message('Video continues without tracking.');
  }
}
$('retryRadar').onclick = trackVideo;

function elapsed() { return (performance.now()-started)/1000; }
function recordingUI(active) {
  document.body.classList.toggle('recording',active);
  $('record').querySelector('span').textContent = active ? 'Stop' : 'Record';
  $('pause').disabled = active;
  for (const b of document.querySelectorAll('.share')) b.disabled = active;
  for (const b of document.querySelectorAll('.sf-rec')) delete b.dataset.time;
}
function recordingTime(seconds) {
  const cut = activeMode?.footage?.(), total = Math.round(cut ? cut.length+outro : duration);
  const text = Math.min(total,Math.floor(seconds))+' / '+total+'s', b = $(section).querySelector('.sf-rec');
  if (b.dataset.time !== text) b.dataset.time = text;
}
function results() {
  return ['strong','b'].map(tag => $(section).querySelector('.result '+tag).textContent);
}
function stopRecording() {
  if (!recorder.active) return;
  recorder.stop();
  recordingUI(false);
}
async function record() {
  drawer.close();
  if (recorder.active) return stopRecording();
  if (!Recorder.supported) return message('Canvas recording unavailable in this browser.');
  if (loading || arming) return;
  if (activeMode?.canRecord && !activeMode.canRecord()) return message('Wait for the video to finish loading.');
  if (!activeMode && !scene && !game.tracking) return message('Wait for the tracker or retry tracking before recording.');
  const from = activeMode;
  let audio = null;
  if (from?.prepare) {
    arming = true;
    try { audio = await from.prepare(); } catch {} finally { arming = false; }
    if (activeMode !== from || document.hidden || !from.canRecord()) return from.resume();
  }
  if (activeMode) {
    activeMode.tick(0,0);
    activeMode.drawExport(ctx(output),0);
  } else {
    pause(false);
    exportRadar(ctx(output));
  }
  ending = card = null;
  started = performance.now();
  try {
    recorder.start(audio);
    recordingUI(true);
  } catch { message('This browser could not start recording.'); }
}

async function share() {
  if (recorder.active) return;
  if (!activeMode && !scene && !game.tracking) return message('Wait for the tracker or retry tracking before sharing.');
  const m = activeMode, from = section, [head,line] = results();
  const text = m?.shareText?.() ?? (m ? `${head}. ${line}. (Parody)` : radarShareText(head,line));
  const hash = m ? m.shareHash?.() ?? (section === 'talk' ? '#talk' : '') : '#radar';
  try {
    await openShare({draw:c => m ? m.drawExport(c,null) : exportRadar(c),text,hash});
    if (section !== from) closeShare();
  } catch { message('Could not make the share image. Try again.'); }
}
document.addEventListener('click',e => { if (e.target.closest?.('.result-bar .share')) share(); });

function closeShare() { document.querySelector('.share-dialog')?.close(); }

function linked() {
  const {hash} = location;
  return hash.startsWith('#bio=') ? 'selfie' : hash === '#talk' ? 'talk' : hash === '#radar' ? 'scan' : null;
}
function go(name) {
  if (name !== section && location.hash) history.replaceState(null,'',location.pathname+location.search);
  mode(name);
}
function mode(name) {
  if (!$(name).hidden) return;
  if (viewer.classList.contains('big')) $('expand').click();
  stopRecording();
  activeMode?.stop();
  if (!scene) demo(index);
  for (const [id, button] of [['scan','scanMode'], ['selfie','bioMode'], ['talk','talkMode']]) {
    $(id).hidden = name !== id;
    $(button).setAttribute('aria-pressed', name === id);
  }
  section = name;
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
  divider.setAttribute('aria-valuenow',Math.round(game.divider*100));
  render();
}
function drag(e) {
  const {left} = stage.getBoundingClientRect(), view = fitRect(stage.clientWidth,stage.clientHeight);
  move((e.clientX-left-view.x)/view.w);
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
  $('expand').setAttribute('aria-label',big ? 'Exit expanded video' : 'Expand video');
  for (const el of document.querySelectorAll('header,nav,#scan .result-bar,footer')) el.inert = big;
  render();
};
$('scanMode').onclick = () => go('scan');
$('bioMode').onclick = () => go('selfie');
$('talkMode').onclick = () => go('talk');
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
$('cameraQuick').onclick = () => camera ? demo(index) : useVideo();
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

addEventListener('hashchange',() => {
  if (!linked()) return;
  closeShare();
  drawer.close();
  mode(linked());
  scrollTo(0,0);
});
new ResizeObserver(() => { if (!activeMode) render(); }).observe(stage);
// Hidden tabs stop drawing, which would leave a frozen clip.
document.addEventListener('visibilitychange',() => { if (document.hidden) stopRecording(); });

demo(0);
palette(false);
if (linked()) mode(linked());
function loop(time) {
  const dt = frameStep(time-last), real = frameStep(time-last,true);
  last = time;
  const seconds = recorder.active ? elapsed() : null;
  if (activeMode) activeMode.tick(dt,seconds);
  else if (!paused && !loading) {
    tick(scene ? dt : real);
  }
  if (recorder.active) {
    if (activeMode) activeMode.drawExport(ctx(output),seconds);
    else exportRadar(ctx(output));
    card ??= cardStart(seconds,activeMode?.footage?.(),duration-outro);
    if (card != null) {
      ending ??= results();
      drawEndCard(ctx(output),...ending,(seconds-card)/.35);
    }
    recordingTime(seconds);
    if (card != null && seconds >= card+outro) stopRecording();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
