// The sound of a local video, for the speakers and for a recording. There is no microphone path here.
export function videoSound(video, Context = globalThis.AudioContext) {
  let context, speakers, tape, delay, late = 0, on = false;
  const settle = (work, ms) => Promise.race([work,new Promise(resolve => setTimeout(resolve,ms))]);

  // Needs a click first. Until it works the video stays muted, so playback never depends on it.
  async function open() {
    if (!Context) return false;
    try {
      context ??= new Context();
      if (context.state !== 'running') await settle(context.resume(),800);
      if (context.state !== 'running') return false;
      if (!tape) {
        const source = context.createMediaElementSource(video);
        speakers = context.createGain();
        tape = context.createMediaStreamDestination();
        delay = context.createDelay(1);
        delay.delayTime.value = late;
        speakers.gain.value = Number(on);
        source.connect(speakers).connect(context.destination);
        source.connect(delay).connect(tape);
      }
      return true;
    } catch { return false; }
  }

  return {
    get on() { return on; },
    async toggle(value = !on) {
      const ready = value && await open();
      on = Boolean(ready);
      if (speakers) speakers.gain.value = Number(on);
      if (ready) video.muted = false;
      return on;
    },
    // Muting an element also mutes the recording, so silence comes from the speaker gain instead.
    async track() {
      if (!hasSound(video) || !await open()) return null;
      video.muted = false;
      return tape.stream.getAudioTracks()[0] ?? null;
    },
    /** Recorded pictures trail the sound, more so when drawing is slow, so the recorded sound waits for them.
     *  `gap` is the usual time between draws. The fit comes from filmed flashes and beeps: 86 ms late when
     *  drawing every 35 ms, about 210 ms at 55. The delay moves at most 10 ms a second while recording. */
    follow(gap, step = Infinity) {
      const target = Math.max(.05,Math.min(.25,.086+5*(gap-.035))), most = .01*step;
      late += Math.max(-most,Math.min(most,target-late));
      if (delay) delay.delayTime.value = late;
      return late;
    },
    reset() {
      on = false;
      if (speakers) speakers.gain.value = 0;
      video.muted = true;
    },
  };
}

// Browsers disagree on how to ask. When none of them can tell, assume there is sound.
export function hasSound(video) {
  if (video.mozHasAudio !== undefined) return video.mozHasAudio;
  if (video.audioTracks) return video.audioTracks.length > 0;
  return video.webkitAudioDecodedByteCount !== 0;
}
