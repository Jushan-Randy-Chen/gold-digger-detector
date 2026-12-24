import test from 'node:test';
import assert from 'node:assert/strict';
import { choreography, talkScore, talkShow, demoPops, showHistory, POSTER, script, newPoints, linePoints, popText, LOOP } from '../src/talk-timing.js';
import { scoreBio } from '../src/bio-parody.js';
import { bendMesh, pose, wrap } from '../src/talk-demo.js';
import { simulatedMesh } from '../src/selfie.js';
import { initTalk } from '../src/talk.js';

test('demo blinks, opens its mouth and loops without losing counts', () => {
  assert.equal(choreography(1.05).blink,true);
  assert.equal(choreography(1.5).blink,false);
  assert.equal(choreography(.5).opening,1);
  assert.equal(choreography(20).moves,40);
  assert.equal(choreography(20).blinks,9);
  for (let i=1;i<=410;i++) {
    const now = choreography(i/10), before = choreography((i-1)/10);
    assert.ok(now.moves >= before.moves && now.blinks >= before.blinks);
  }
});

test('scripted timing builds to a peak, then drops for the payoff', () => {
  const arc = [0,5,12,18].map(t => talkScore(t));
  assert.deepEqual(arc.map(r => r.phase),[0,1,2,3]);
  assert.ok(arc[0].score < arc[1].score && arc[1].score < arc[2].score);
  assert.ok(arc[2].score > arc[3].score);
  assert.deepEqual(talkScore(0),talkScore(0,''));
});

test('typed jokes apply scoreBio deltas and clamp the result', () => {
  assert.equal(talkScore(0,'vesting cliff').score,58);
  assert.equal(talkScore(0,'split equity fairly').score,42);
  assert.equal(talkScore(14,'yacht '.repeat(20)).score,100);
  assert.equal(talkScore(18,'split the bill '.repeat(10)).score,0);
});

test('subtitles run one at a time and their points come from scoreBio',() => {
  assert.equal(script.length,5);
  script.forEach((line,i) => {
    assert.ok(line.at < line.hit && line.hit < line.end && line.end <= (script[i+1]?.at ?? LOOP));
    assert.equal(talkShow(line.hit).line,line.text);
    const landed = demoPops(line.hit+.01).filter(p => p.side === 1);
    assert.ok(landed.length);
    assert.equal(landed.reduce((n,p) => n+p.delta,50),scoreBio(line.text).score);
  });
  assert.equal(popText(demoPops(script[0].hit)[0]),'+8 vesting cliff');
  assert.equal(popText(demoPops(script[4].hit)[0]),'−10 split the bill');
});

test('the demo starts on the first line, peaks on the fourth and drops on the punchline',() => {
  assert.equal(talkShow(0).line,script[0].text);
  const peak = showHistory.reduce((a,b) => b.score > a.score ? b : a);
  assert.ok(peak.time >= 10 && peak.time < 14);
  assert.equal(talkShow(peak.time).verdict,'UNICORN WEDDING');
  assert.ok(showHistory.filter(p => p.time < 10).every(p => p.score < 80));
  assert.ok(script[4].hit+2 <= 17.5);
  const end = talkShow(LOOP-.01);
  assert.equal(end.verdict,'DUTCH BY DESIGN');
  assert.ok(end.score < peak.score-40 && end.score < talkShow(0).score);
  assert.equal(talkShow(13.9).opening,0);
  for (const t of [0,1.5,7,13.5,17.5]) {
    const {score,line,verdict} = talkShow(t), next = talkShow(t+LOOP);
    assert.deepEqual([next.score,next.line,next.verdict],[score,line,verdict]);
  }
});

test('typing pops only newly matched points',() => {
  const yacht = linePoints('yacht');
  assert.deepEqual(newPoints([],yacht),[{label:'yacht',delta:6}]);
  assert.deepEqual(newPoints(yacht,linePoints('a yacht')),[]);
  assert.deepEqual(newPoints(yacht,linePoints('yacht yacht')),[{label:'yacht',delta:6}]);
  assert.deepEqual(newPoints(linePoints('yacht yacht'),yacht),[]);
  assert.deepEqual(newPoints(yacht,linePoints('yacht go dutch')),[{label:'dutch treat',delta:-6}]);
});

test('the mesh follows the jaw, and reduced motion holds the pose',() => {
  const mesh = simulatedMesh();
  assert.deepEqual(bendMesh(mesh,0),mesh);
  const talking = bendMesh(mesh,1);
  assert.ok(talking.some((p,i) => i < 468 && p.y > mesh[i].y+10));
  assert.deepEqual(pose({t:13},true),pose({t:3},true));
  assert.notDeepEqual(pose({t:13},false),pose({t:3},false));
});

test('the poster frame shows the peak line mid-word with its points',() => {
  const show = talkShow(POSTER);
  assert.equal(show.line,script[3].text);
  assert.ok(show.score >= 90 && show.lid === 0 && show.opening > .5);
  assert.ok(demoPops(POSTER).some(p => p.label === 'liquidity event'));
});

test('long subtitles wrap, split and end in an ellipsis',() => {
  const size = s => s.length;
  assert.deepEqual(wrap('one two three',7,size),['one two','three']);
  assert.deepEqual(wrap('abcdefghij',4,size),['abcd','efgh','ij']);
  const long = wrap('word '.repeat(90),20,size);
  assert.equal(long.length,3);
  assert.ok(long[2].endsWith('…') && long.every(s => s.length <= 20));
});

// Just enough DOM to run the Talk controller.
function mount(reduce, detect, size = {videoWidth:640,videoHeight:480}) {
  const drawn = [];
  // Each fake canvas remembers its last text, so a cached label is recognizable when drawn.
  const context = canvas => new Proxy({drawImage:source => drawn.push(source),fillText:text => canvas.text = text,
    measureText:text => ({width:20*String(text).length}),createLinearGradient:() => ({addColorStop() {}}),
    createRadialGradient:() => ({addColorStop() {}})},{get:(o,k) => o[k] ?? (() => {}),set:() => true});
  const element = () => {
    const attributes = {}, el = {textContent:'',value:'',hidden:false,style:{},dataset:{},getContext:() => context(el),setAttribute:(k,v) => attributes[k] = v,
      getAttribute:k => attributes[k],removeAttribute() {},pause() {},load() {},play:async () => {},readyState:0};
    return el;
  };
  const video = element(), parts = {};
  const media = {matches:reduce};
  Object.assign(globalThis,{Path2D:class {},matchMedia:() => media,
    document:{createElement:tag => tag === 'video' ? video : element()}});
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async () => {
    Object.assign(video,{readyState:2,...size,currentTime:1});
    const track = {stop() {}};
    return {getTracks:() => [track],getVideoTracks:() => [track]};
  }}}});
  const root = {...element(),querySelector:s => parts[s] ??= element(),querySelectorAll:() => []};
  const talk = initTalk(root,() => {},async () => ({edges:[],detector:{close() {},detectForVideo:detect}}));
  return {talk,video,drawn,$:s => root.querySelector(s),score:() => root.querySelector('strong').textContent};
}
const shown = t => talkShow(t).score+' / 100';

test('reduced motion waits on the poster, plays on request and still records the whole joke',() => {
  const {talk,$,score} = mount(true);
  for (let i=0;i<30;i++) talk.tick(.1,null);
  assert.equal(score(),shown(POSTER));
  assert.equal($('.play').getAttribute('aria-label'),'Play demo');
  assert.equal(talk.canRecord(),true);
  talk.tick(0,0);
  assert.equal(score(),shown(0));
  talk.tick(.1,15.5);
  assert.equal(score(),shown(15.5));
  talk.tick(.1,null);
  assert.equal(score(),shown(POSTER));
  $('.play').onclick();
  talk.tick(.05,null);
  assert.equal(score(),shown(.05));
  talk.tick(1.5,null);
  $('.play').onclick();
  talk.tick(5,null);
  assert.equal(score(),shown(1.55));
  talk.stop();
  talk.tick(1,null);
  assert.equal(score(),shown(POSTER));
});

test('without the preference the demo plays from the first frame',() => {
  const {talk,$,score} = mount(false);
  talk.tick(1.5,null);
  assert.equal(score(),shown(1.5));
  assert.equal($('.play').getAttribute('aria-label'),'Pause demo');
});

test('a moving live score stays out of the live region, status messages do not',async () => {
  let face = [];
  const {talk,video,$} = mount(false,() => ({faceLandmarks:face}));
  $('.webcam').onclick();
  await new Promise(resolve => setTimeout(resolve,5));
  talk.tick(.1,null);
  assert.equal($('strong').textContent,'Looking for a face');
  assert.equal($('.result').getAttribute('aria-live'),'polite');
  face = [Array.from({length:478},() => ({x:.5,y:.5}))];
  video.currentTime = 2;
  talk.tick(.1,null);
  assert.equal($('strong').textContent,'50 / 100');
  assert.equal($('.result').getAttribute('aria-live'),'off');
  assert.equal($('.play').hidden,true);
  talk.stop();
});

// Eyes and mouth only, on otherwise flat points.
function person(blink) {
  const face = Array.from({length:478},() => ({x:.5,y:.5}));
  for (const id of [133,263,291,454]) face[id] = {x:.7,y:.5};
  for (const id of [144,153,380,373]) face[id] = {x:.5,y:blink ? .51 : .56};
  return face;
}

test('portrait video reaches the model without side bars, once per frame',async () => {
  const seen = [];
  const {talk,video,drawn,$} = mount(false,source => { seen.push([source.width,source.height]); return {faceLandmarks:[person()]}; },
    {videoWidth:1080,videoHeight:1920});
  $('.webcam').onclick();
  await new Promise(resolve => setTimeout(resolve,5));
  talk.tick(.02,null);
  assert.deepEqual(seen,[[366,650]]);
  // The video moves on by itself. Without a new frame time, picture and mesh both stay put.
  talk.tick(.02,null);
  assert.equal(seen.length,1);
  assert.equal(drawn.filter(source => source === video).length,1);
  video.currentTime = 2;
  talk.tick(.02,null);
  assert.equal(seen.length,2);
  assert.equal(drawn.filter(source => source === video).length,2);
  talk.stop();
});

test('movement pops leave with the face, caption pops stay',async () => {
  let faces = [person()];
  const {talk,video,drawn,$} = mount(false,() => ({faceLandmarks:faces}));
  $('.webcam').onclick();
  await new Promise(resolve => setTimeout(resolve,5));
  const next = () => {
    drawn.length = 0;
    video.currentTime++;
    talk.tick(.05,null);
    return drawn.map(source => source.text).filter(text => /^[+−]/.test(text)).sort();
  };
  next();
  faces = [person(true)];
  $('#talk-caption').value = 'yacht';
  assert.deepEqual(next(),['+6 vesting blink','+6 yacht']);
  faces = [];
  assert.deepEqual(next(),['+6 yacht']);
  talk.stop();
});

const srt = `1
00:00:01,000 --> 00:00:03,000
We have a vesting cliff

2
00:00:05,000 --> 00:00:07,000
so we split the bill
`;
async function footage() {
  const asked = [], talk = mount(false,() => ({faceLandmarks:[]}),{videoWidth:1080,videoHeight:1920}), {video,$} = talk;
  navigator.mediaDevices.getUserMedia = async options => { asked.push(options); throw new Error('no camera'); };
  URL.createObjectURL = () => 'blob:clip';
  URL.revokeObjectURL = () => {};
  let now = 0;
  Object.defineProperty(video,'currentTime',{configurable:true,get:() => now,set(value) { now = value; video.onseeking?.(); setTimeout(() => video.onseeked?.()); }});
  Object.assign(video,{duration:14,readyState:2,paused:true,videoWidth:1080,videoHeight:1920,
    play:async () => { video.paused = false; },pause() { video.paused = true; }});
  $('input').onchange({target:{files:[{}]}});
  await new Promise(resolve => setTimeout(resolve,5));
  const bytes = new TextEncoder().encode(srt).buffer;
  const add = async (buffer = bytes) => $('.cue-file').onchange({target:{files:[{size:buffer.byteLength,arrayBuffer:async () => buffer}]}});
  // Playback moves without a seek event. A seek or a loop has one.
  const at = t => { now = t; talk.drawn.length = 0; talk.talk.tick(.05,null); return talk.drawn.map(source => source.text); };
  return {...talk,asked,add,at,seek:t => { video.currentTime = t; }};
}

test('subtitles show, score and pop by video time, through seeks and loops',async () => {
  const {talk,add,at,seek,score,$} = await footage();
  at(2);
  assert.equal(score(),'Looking for a face');
  await add();
  assert.equal($('.cue-note').textContent,'2 lines, 2 with points.');
  assert.ok(at(1.5).includes('We have a vesting cliff'));
  assert.equal(score(),'50 / 100');
  assert.ok(at(3).includes('+8 vesting cliff'));
  assert.equal(score(),'58 / 100');
  assert.ok(at(7).includes('−10 split the bill'));
  assert.equal(score(),'40 / 100');
  seek(3); at(3);
  assert.equal(score(),'58 / 100');
  seek(0); at(0);
  assert.equal(score(),'50 / 100');
  $('#talk-caption').value = 'yacht';
  const over = at(2);
  assert.ok(over.includes('yacht') && !over.includes('We have a vesting cliff'));
  const typed = at(3);
  assert.equal(score(),'56 / 100');
  assert.ok(typed.includes('+6 yacht') && !typed.includes('+8 vesting cliff'));
  talk.stop();
});

test('removing subtitles, a bad file or a new source leaves none behind',async () => {
  const {talk,add,at,score,$} = await footage();
  await add(); at(3);
  await add(new TextEncoder().encode('not subtitles').buffer);
  assert.match($('.cue-note').textContent,/^No subtitle lines/);
  at(3);
  assert.equal(score(),'58 / 100');
  $('.no-cues').onclick(); at(3);
  assert.equal(score(),'Looking for a face');
  assert.equal(talk.footage(),null);
  await add(); at(3);
  assert.ok(talk.footage());
  $('input').onchange({target:{files:[{}]}});
  await new Promise(resolve => setTimeout(resolve,5));
  at(3);
  assert.equal(score(),'Looking for a face');
  assert.equal($('.cues').textContent,'Add subtitles');
  talk.stop();
});

test('recording with subtitles plays the clip once from the start and holds its last frame',async () => {
  const {talk,video,asked,add,at,score} = await footage();
  at(6);
  await talk.prepare();
  assert.equal(video.currentTime,6,'without subtitles the video is left where it is');
  await add(); at(6);
  await talk.prepare();
  assert.deepEqual([video.currentTime,video.paused],[0,true]);
  talk.tick(0,0);
  assert.deepEqual([video.paused,video.loop,score()],[false,false,'50 / 100']);
  assert.deepEqual(talk.footage(),{length:14,over:false});
  Object.defineProperty(video,'currentTime',{configurable:true,value:14});
  talk.tick(.05,14);
  assert.deepEqual([video.paused,talk.footage().over,score()],[true,true,'40 / 100']);
  talk.tick(.05,null);
  assert.deepEqual([video.paused,video.loop],[false,true]);
  assert.deepEqual(asked,[]);
  talk.stop();
});

test('a video that learns its length late gets its last line back in range',async () => {
  const {talk,video,add,at,score} = await footage();
  video.duration = 1.5;
  await add(); at(7);
  assert.notEqual(score(),'40 / 100');
  video.duration = 14;
  video.ondurationchange();
  at(7);
  assert.equal(score(),'40 / 100');
  talk.stop();
});

test('the camera is only ever asked for pictures',async () => {
  const {asked,$} = await footage();
  $('.webcam').onclick();
  await new Promise(resolve => setTimeout(resolve,5));
  assert.deepEqual(asked,[{video:true,audio:false}]);
});
