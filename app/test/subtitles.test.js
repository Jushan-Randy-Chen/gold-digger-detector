import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSubtitles, decodeSubtitles, MAX_BYTES } from '../src/subtitles.js';
import { cueLines, cueShow, linePoints, liveScore, LOOP } from '../src/talk-timing.js';
import { videoSound, hasSound } from '../src/sound.js';
import { Recorder, withSound, cardStart } from '../src/recorder.js';

test('SRT: BOM, CRLF, multi-line cues, missing blank lines and bad cues',() => {
  const srt = '\uFEFF1\r\n00:00:01,000 --> 00:00:02,500\r\nHello there\r\nsecond row\r\n\r\n' +
    '2\r\n00:00:09,000 --> 00:00:08,000\r\nends before it starts\r\n\r\n3\r\nnot a time --> at all\r\nskipped\r\n\r\n' +
    '4\r\n00:75:00,000 --> 00:76:00,000\r\nminute 75\r\n\r\n5\r\n01:00:03,5 --> 01:00:04,000\r\nlate\r\n' +
    '6\r\n00:00:05,000 --> 00:00:06,000\r\n<i>early</i> {\\an8}<font color="red">tag</font>\r\n';
  assert.deepEqual(parseSubtitles(srt),[
    {at:1,end:2.5,lines:['Hello there','second row']},
    {at:5,end:6,lines:['early tag']},
    {at:3603.5,end:3604,lines:['late']},
  ]);
});

test('old Mac line endings work too',() => {
  assert.deepEqual(parseSubtitles('1\r00:00:01,000 --> 00:00:02,000\rone\r\r2\r00:00:03,000 --> 00:00:04,000\rtwo\r').map(c => c.lines),[['one'],['two']]);
});

test('VTT: header, notes, settings, short times, voices and entities',() => {
  const vtt = 'WEBVTT - title\n\nNOTE a comment\nstill a comment\n\nSTYLE\n::cue {color:red}\n\nintro\n00:01.000 --> 00:02.000 align:start position:0%\n' +
    '<v Sam>Fish &amp; chips <00:01.500><c.big>now</c>\n\n00:03.000 --> 00:04.000\n1 < 2 and I <3 you\n';
  assert.deepEqual(parseSubtitles(vtt),[{at:1,end:2,lines:['Fish & chips now']},{at:3,end:4,lines:['1 < 2 and I <3 you']}]);
});

test('subtitle files are capped and never fatal',() => {
  assert.deepEqual(parseSubtitles(''),[]);
  assert.deepEqual(parseSubtitles('just words\n\nno times'),[]);
  assert.deepEqual(parseSubtitles('00:01.000 --> 00:02.000\nx\n\n'+' '.repeat(MAX_BYTES)),[]);
  const many = Array.from({length:4000},(_,i) => `00:00:01,000 --> 00:00:02,000\nrow ${i}\n`).join('\n');
  assert.equal(parseSubtitles(many).length,3000);
  assert.equal(parseSubtitles('00:01.000 --> 00:02.000\n'+'a'.repeat(999))[0].lines[0].length,300);
});

test('UTF-8, UTF-16 and old Windows files all decode',() => {
  assert.equal(decodeSubtitles(new TextEncoder().encode('fiancée').buffer),'fiancée');
  assert.equal(decodeSubtitles(new Uint8Array([0xFF,0xFE,0x68,0,0x69,0]).buffer),'hi');
  assert.equal(decodeSubtitles(new Uint8Array([0x63,0x61,0x66,0xE9]).buffer),'café');
});

const cue = (at,end,...lines) => ({at,end,lines});
const clip = cueLines([
  cue(0,2,'Good evening.'),
  cue(2,5,'There is a vesting cliff'),
  cue(6,9,'on the cap table for the prenup.'),
  cue(14,18,'We could split the bill, okay then?'),
]);

test('spoken lines climb together and a losing line drops the score',() => {
  const at = t => liveScore([],t,'',cueShow(clip,t).banked).score;
  assert.deepEqual([1,5,9,13,18].map(at),[50,58,67,67,40]);
  assert.equal(linePoints('split the bill')[0].delta,-10);
});

test('points land on the phrase, with pops that match the scorer',() => {
  const [,,,last] = clip.lines;
  assert.ok(last.hit > 16 && last.hit < 17);
  assert.equal(cueShow(clip,last.hit-.01).banked,17);
  assert.deepEqual(cueShow(clip,last.hit+.01).pops.map(({label,delta,side}) => ({label,delta,side})),[{label:'split the bill',delta:-10,side:1}]);
  const two = cueShow(clip,clip.lines[2].hit+.01).pops;
  assert.deepEqual(two.map(p => p.slot),[0,1]);
  assert.equal(cueShow(clip,3).line,'There is a vesting cliff');
  assert.equal(cueShow(clip,5.5).line,'');
});

test('the score depends only on the video time, and a line counts for 20 seconds',() => {
  const there = [1,5,9,17.5].map(t => cueShow(clip,t)), back = [17.5,9,5,1].map(t => cueShow(clip,t)).reverse();
  assert.deepEqual(there,back);
  const {hit} = clip.lines[1];
  assert.equal(cueShow(cueLines([cue(2,5,'There is a vesting cliff')]),hit+LOOP).banked,8);
  assert.equal(cueShow(cueLines([cue(2,5,'There is a vesting cliff')]),hit+LOOP+.1).banked,0);
});

test('rolling captions score a repeated line once, a later repeat scores again',() => {
  const rolling = cueLines([cue(0,2,'a yacht'),cue(2,4,'a yacht','and brunch')]);
  assert.equal(cueShow(rolling,4).banked,9);
  assert.equal(cueShow(cueLines([cue(0,2,'a yacht'),cue(3,4,'a yacht')]),4).banked,12);
});

test('a line cut off by the end of the video still lands',() => {
  const {lines} = cueLines([cue(8,30,'we should split the bill'),cue(12,14,'after the end')],10);
  assert.equal(lines.length,1);
  assert.ok(lines[0].hit < 10);
});

test('a typed caption replaces spoken points',() => {
  assert.equal(liveScore([],1,'yacht',30).score,56);
  assert.equal(liveScore([],1,'',30).score,80);
});

test('the end card waits for the footage, with a way out if the player stalls',() => {
  assert.equal(cardStart(17.4,null,17.5),null);
  assert.equal(cardStart(17.6,null,17.5),17.6);
  assert.equal(cardStart(19,{length:20,over:false},17.5),null);
  assert.equal(cardStart(20.1,{length:20,over:true},17.5),20.1);
  assert.equal(cardStart(21.1,{length:20,over:false},17.5),21.1);
});

// Records what each MediaRecorder was given. `refuse` decides which types throw.
function studio(t, refuse) {
  const made = [], saved = [];
  class Track { constructor(kind) { this.kind = kind; } stop() { this.stopped = true; } clone() { return new Track(this.kind); } }
  globalThis.MediaRecorder = class {
    static isTypeSupported() { return true; }
    constructor(stream, {mimeType}) { if (refuse(mimeType)) throw new Error('no'); Object.assign(this,{stream,mimeType,state:'inactive'}); made.push(this); }
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; }
  };
  globalThis.document = {createElement:() => ({click() {}})};
  const real = globalThis.setTimeout;
  globalThis.setTimeout = () => 0;
  t.after(() => { delete globalThis.MediaRecorder; delete globalThis.document; globalThis.setTimeout = real; });
  const captureStream = () => { const tracks = [new Track('video')]; return {getTracks:() => tracks,addTrack:x => tracks.push(x)}; };
  return {made,saved,sound:new Track('audio'),rec:new Recorder({captureStream},{onsaved:(...args) => saved.push(args)})};
}
const kinds = made => made.stream.getTracks().map(track => track.kind);

test('a recording takes the video sound, AAC first, and leaves the original track alive',t => {
  const {made,saved,sound,rec} = studio(t,() => false);
  rec.start(sound);
  assert.deepEqual(kinds(made[0]),['video','audio']);
  assert.match(made[0].mimeType,/^video\/mp4;codecs=avc1.*,mp4a\.40\.2$/);
  made[0].ondataavailable({data:new Blob(['x'])});
  rec.stop(); made[0].onstop();
  assert.ok(made[0].stream.getTracks().every(track => track.stopped) && !sound.stopped);
  assert.deepEqual(saved,[['mp4','aac']]);
  rec.start();
  assert.deepEqual(kinds(made[1]),['video']);
  assert.ok(withSound(['video/webm;codecs=vp9'])[0].endsWith('vp9,opus'));
});

test('sound that cannot be encoded falls back to a silent clip',t => {
  const {made,sound,rec} = studio(t,type => /mp4a|opus/.test(type));
  rec.start(sound);
  assert.deepEqual(kinds(made[0]),['video']);
  assert.ok(rec.active);
});

test('an encoder that dies on sound records silently next time, in the same format',t => {
  const {made,sound,rec} = studio(t,() => false);
  rec.start(sound); made[0].onerror();
  rec.start(sound);
  assert.deepEqual(kinds(made[1]),['video']);
  assert.match(made[1].mimeType,/^video\/mp4/);
});

function audioContext(state = 'suspended', allowed = true) {
  const track = {kind:'audio'}, node = () => ({connect:next => next}), gain = {value:1}, delayTime = {value:0};
  return {gain,track,delayTime,Context:class {
    state = state;
    destination = {};
    async resume() { if (allowed) this.state = 'running'; }
    createMediaElementSource() { return node(); }
    createGain() { return Object.assign(node(),{gain}); }
    createDelay() { return Object.assign(node(),{delayTime}); }
    createMediaStreamDestination() { return {stream:{getAudioTracks:() => [track]}}; }
  }};
}

test('recording hears the video while the speakers stay off',async () => {
  const video = {muted:true}, {Context,gain,track} = audioContext(), sound = videoSound(video,Context);
  assert.equal(await sound.track(),track);
  assert.deepEqual([video.muted,gain.value,sound.on],[false,0,false]);
  assert.equal(await sound.toggle(),true);
  assert.equal(gain.value,1);
  sound.reset();
  assert.deepEqual([video.muted,gain.value,sound.on],[true,0,false]);
});

test('recorded sound waits for the picture and never jumps mid-clip',async () => {
  const {Context,delayTime} = audioContext(), sound = videoSound({muted:true},Context);
  sound.follow(.035);
  await sound.track();
  assert.ok(Math.abs(delayTime.value-.086) < .003);
  sound.follow(.12,1);
  assert.ok(Math.abs(delayTime.value-.096) < .003);
  sound.follow(.055);
  assert.ok(Math.abs(delayTime.value-.186) < .003);
  sound.follow(1);
  assert.equal(delayTime.value,.25);
});

test('blocked or missing sound leaves the video muted and the clip silent',async () => {
  for (const Context of [undefined,class { constructor() { throw new Error('blocked'); } }]) {
    const video = {muted:true}, sound = videoSound(video,Context ?? null);
    assert.equal(await sound.track(),null);
    assert.equal(await sound.toggle(),false);
    assert.equal(video.muted,true);
  }
  const quiet = {muted:true,mozHasAudio:false};
  assert.equal(await videoSound(quiet,audioContext().Context).track(),null);
  assert.deepEqual([hasSound(quiet),hasSound({webkitAudioDecodedByteCount:0}),hasSound({})],[false,false,true]);
});
