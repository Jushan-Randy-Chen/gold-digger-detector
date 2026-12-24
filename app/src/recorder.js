// Records the export canvas to a file. MP4 (H.264) first: X rejects WebM uploads.
const TYPES = [
  'video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.4d0028', 'video/mp4;codecs=avc1.42e028', 'video/mp4;codecs=avc1',
  'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4',
];

export const pickTypes = (supported) => TYPES.filter((type) => supported(type));
export const extension = (type) => (type.includes('mp4') ? 'mp4' : 'webm');

export class Recorder {
  #failed = new Set();
  #latest = null;

  constructor(canvas, { onsaved, onerror, onempty } = {}) {
    Object.assign(this, { canvas, onsaved, onerror, onempty, rec: null });
  }

  static get supported() {
    return 'MediaRecorder' in window && !!HTMLCanvasElement.prototype.captureStream;
  }

  get active() { return !!this.rec; }

  start() {
    const stream = this.canvas.captureStream(30);
    // isTypeSupported can say yes to an encoder that then refuses to start.
    for (const type of pickTypes((t) => !this.#failed.has(t) && MediaRecorder.isTypeSupported(t))) {
      try { return this.#begin(stream, type); } catch { this.#failed.add(type); }
    }
    stream.getTracks().forEach((t) => t.stop());
    this.#failed.clear(); // let the next press try everything again
    throw new Error('No working video encoder');
  }

  #begin(stream, type) {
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
        this.#failed.add(type);
        return tell('onerror');
      }
      const mime = rec.mimeType || type, a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(chunks, { type: mime }));
      a.download = `gold-digger-detector-${Date.now()}.${extension(mime)}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      tell('onsaved', extension(mime));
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
