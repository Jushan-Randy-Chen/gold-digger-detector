import {test} from 'node:test';
import assert from 'node:assert/strict';
import {faceInFrame, faceMetrics, meshTimestamp, releaseMetrics} from '../src/face-mesh.js';
import {liveScore} from '../src/talk-timing.js';
import {detect,videoRect} from '../src/detector.js';
import {VIEW} from '../src/view.js';

function landmarks(eyeGap,lipGap,nose=50) {
  const pts = Array.from({length:478},()=>({x:0,y:0}));
  for (const id of [133,263,291]) pts[id].x = 100;
  for (const id of [144,153,380,373]) pts[id].y = eyeGap;
  pts[14].y = lipGap;
  pts[454].x = 100;
  pts[1].x = nose;
  return pts;
}

test('blink and mouth count edges once with hysteresis and no first-frame bonus',()=>{
  let m = faceMetrics(landmarks(12,25));
  assert.deepEqual([m.blinks,m.moves],[0,0]);
  for (const [eyes,mouth] of [[26,1],[12,25],[18,14],[14,25]]) {
    m = faceMetrics(landmarks(eyes,mouth),m);
  }
  assert.deepEqual([m.blinks,m.moves,m.blink,m.open],[1,1,true,true]);
  m = faceMetrics(landmarks(25,2),m);
  m = faceMetrics(landmarks(12,24),m);
  assert.deepEqual([m.blinks,m.moves,m.opening],[2,2,.48]);
});

test('head offset changes sign and survives scaling and rotation',()=>{
  const face = landmarks(22,2,75);
  assert.equal(faceMetrics(face).yaw,.5);
  assert.equal(faceMetrics(landmarks(22,2,25)).yaw,-.5);
  assert.deepEqual(faceMetrics(face.map(({x,y})=>({x:30-2*y,y:45+2*x}))),faceMetrics(face));
});

test('movement bonuses expire, typed jokes survive face loss, extremes clamp',()=>{
  const samples = [{time:0,blinks:0,moves:0,yaw:0},{time:1,blinks:1,moves:2,yaw:.5}];
  assert.equal(liveScore(samples,1,'vesting cliff').score,77);
  assert.equal(liveScore(samples,2.1).score,50);
  assert.equal(liveScore([],4,'vesting cliff').score,58);
  assert.equal(liveScore(samples,4).score,50);
  assert.equal(liveScore(samples,1,'yacht '.repeat(20)).score,100);
  assert.equal(liveScore([],1,'split the bill '.repeat(10)).score,0);
});

test('only head movement scores: held angles, landmark jitter and tracking gaps earn nothing',()=>{
  const hold = (yaw,segment=0) => Array.from({length:60},(_,i)=>({time:i/30,blinks:0,moves:0,yaw:yaw+.03*Math.sin(i*2.4),segment}));
  for (const yaw of [-.8,-.3,0,.1,.3,.5,1]) assert.deepEqual(liveScore(hold(yaw),1.97),{score:50,verdict:'DUTCH BY DESIGN'});
  const turn = [0,.2,.4,.6].map((yaw,i)=>({time:i/2,blinks:0,moves:0,yaw,segment:0}));
  assert.equal(liveScore(turn,1.5).score,58);
  assert.equal(liveScore(turn.map(s=>({...s,yaw:-s.yaw})),1.5).score,58);
  assert.equal(liveScore(turn,4).score,50);
  assert.equal(liveScore([...hold(-.5,0).slice(0,30),...hold(.5,1).slice(30)],1.97).score,50);
});

test('losing the face starts a new stretch for head turns',()=>{
  const left = faceMetrics(landmarks(22,2,25)), right = faceMetrics(landmarks(22,2,75),releaseMetrics(left));
  assert.notEqual(left.segment,right.segment);
  assert.equal(faceMetrics(landmarks(22,2,75),left).segment,left.segment);
  assert.equal(liveScore([left,right].map((s,time)=>({...s,time})),1).score,50);
});

test('the face model sees the bare picture and its points land inside the picture on the stage',()=>{
  const source = {width:366,height:650}, rect = {x:367,y:0,w:366,h:650}, seen = [];
  const detector = found=>({detectForVideo:(...args)=>{ seen.push(args); return {faceLandmarks:found}; }});
  const face = Array.from({length:478},(_,i)=>({x:i/477,y:1-i/477}));
  const points = faceInFrame(detector([face]),source,rect,40);
  assert.deepEqual(seen,[[source,40]]);
  assert.deepEqual([points[0],points[477]],[{x:367,y:650},{x:733,y:0}]);
  assert.equal(faceInFrame(detector([]),source,rect,41),null);
  assert.equal(faceInFrame(detector([face.slice(0,468)]),source,rect,42),null);
});

test('Radar passes the video to COCO and maps only people into the letterboxed frame', async()=>{
  for (const [videoWidth,videoHeight] of [[640,960],[1920,800]]) {
    const source = {videoWidth,videoHeight};
    const net = {detect: async input=>{
      assert.equal(input,source);
      return [{class:'person',bbox:[0,0,videoWidth,videoHeight]},{class:'car'}];
    }};
    const tracks = await detect(net,source);
    assert.equal(tracks.length,1);
    const {x,y,w,h} = tracks[0].box;
    assert.deepEqual({x,y,w,h},{x:videoRect(source).x,y:videoRect(source).y,w:videoRect(source).w,h:videoRect(source).h});
    assert.equal(x*2+w,VIEW.w);
    assert.equal(y*2+h,VIEW.h);
    assert.ok(x>=0 && y>=0);
  }
});

test('relative eye closure and small lip movements count across different resting shapes',()=>{
  for (const [eye,lip] of [[19,0],[35,6]]) {
    let m = faceMetrics(landmarks(eye,lip));
    for (const [scale,gap] of [[.95,1],[.6,8],[.73,5],[.61,8],[1,1]]) {
      m = faceMetrics(landmarks(eye*scale,lip+gap),Object.freeze(m));
    }
    assert.deepEqual([m.blinks,m.moves,m.blink,m.open],[1,1,false,false]);
  }
});

test('a gap preserves totals without counting a transition across the gap',()=>{
  let m = faceMetrics(landmarks(30,0));
  m = faceMetrics(landmarks(10,10),m);
  m = faceMetrics(landmarks(30,0),m);
  m = faceMetrics(landmarks(10,10),releaseMetrics(Object.freeze(m)));
  assert.deepEqual([m.blinks,m.moves],[1,1]);
  m = faceMetrics(landmarks(30,0),m);
  m = faceMetrics(landmarks(10,10),m);
  assert.deepEqual([m.blinks,m.moves],[2,2]);
  assert.equal(faceMetrics(landmarks(30,0)).moves,0);
});

test('mesh timestamps advance in whole milliseconds on repeated or earlier clock values',()=>{
  let last = -1;
  assert.deepEqual([20.2,20.2,20.9,4,80].map(now => last = meshTimestamp(last,now)),[20,21,22,23,80]);
});

test('Radar keeps COCO boxes in view pixels for the clean 4K playback canvas',async()=>{
  const frame = {width:VIEW.w,height:VIEW.h};
  const net = {detect:async input=>{
    assert.equal(input,frame);
    return [{class:'person',bbox:[310,50,80,280]}];
  }};
  const [track] = await detect(net,frame);
  assert.deepEqual(track.box,{x:310,y:50,w:80,h:280});
});
