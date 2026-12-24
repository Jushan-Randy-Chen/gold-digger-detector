// Records the export canvas to a file. MP4 (H.264) first: X rejects WebM uploads.
const TYPES = [
  'video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.4d0028', 'video/mp4;codecs=avc1.42e028', 'video/mp4;codecs=avc1',
  'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4',
];

export const pickTypes = (supported) => TYPES.filter((type) => supported(type));
// AAC first: it is the MP4 sound X documents. Chromium without AAC can still put Opus in MP4.
export const withSound = (types) => types.filter((t) => t.includes('codecs')).flatMap((t) =>
  (t.includes('mp4') ? ['mp4a.40.2', 'opus'] : ['opus']).map((codec) => `${t},${codec}`));
export const extension = (type) => (type.includes('mp4') ? 'mp4' : 'webm');

export class Recorder {
  #failed = new Set();
  #latest = null;
  #silent = false;

  constructor(canvas, { onsaved, onerror, onempty } = {}) {
    Object.assign(this, { canvas, onsaved, onerror, onempty, rec: null });
  }

  static get supported() {
    return 'MediaRecorder' in window && !!HTMLCanvasElement.prototype.captureStream;
  }

  get active() { return !!this.rec; }

  /** `sound` is an audio track to include. If no encoder takes it, the clip is silent. */
  start(sound = null) {
    const usable = (t) => !this.#failed.has(t) && MediaRecorder.isTypeSupported(t);
    if (sound && !this.#silent) {
      const stream = this.canvas.captureStream(30);
      // A copy, because the recorder stops its tracks and the video still needs the original.
      stream.addTrack(sound.clone());
      for (const type of withSound(TYPES).filter(usable)) {
        try { return this.#begin(stream, type, true); } catch { this.#failed.add(type); }
      }
      stream.getTracks().forEach((t) => t.stop());
    }
    const stream = this.canvas.captureStream(30);
    // isTypeSupported can say yes to an encoder that then refuses to start.
    for (const type of pickTypes(usable)) {
      try { return this.#begin(stream, type); } catch { this.#failed.add(type); }
    }
    stream.getTracks().forEach((t) => t.stop());
    this.#failed.clear();
    this.#silent = false; // let the next press try everything again
    throw new Error('No working video encoder');
  }

  #begin(stream, type, sound = false) {
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 14e6 }), chunks = [];
    let done = false;
    const finish = (error) => {
      if (done) return;
      done = true;
      // Still current means nobody pressed Stop. Older recorders must not report over a newer one.
      const stopped = this.rec !== rec, tell = (event, ...args) => this.#latest === rec && this[event]?.(...args);
      if (!stopped) this.rec = null;
      stream.getTracks().forEach((t) => t.stop());
      if (!chunks.length && stopped) return tell('onempty');
      if (!chunks.length || (error && !stopped)) {
        if (sound) this.#silent = true; // the next press records without it
        else this.#failed.add(type);
        return tell('onerror');
      }
      const mime = rec.mimeType || type, a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(chunks, { type: mime }));
      a.download = `gold-digger-detector-${Date.now()}.${extension(mime)}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      tell('onsaved', extension(mime), sound ? /mp4a/.test(type) ? 'aac' : 'opus' : null);
    };
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onerror = () => finish(true);
    rec.onstop = () => finish();
    rec.start(1000);
    this.rec = this.#latest = rec;
  }

  stop() {
    const { rec } = this;
    this.rec = null;
    if (rec && rec.state !== 'inactive') rec.stop();
  }
}

/** When the end card starts, in seconds, or null if it is not time yet. `footage` is {length, over} for a clip
 *  that plays once. The extra second covers a player that never reaches its end. */
export function cardStart(seconds, footage, limit) {
  const due = footage ? footage.over || seconds > footage.length + 1 : seconds > limit;
  return due ? seconds : null;
}
