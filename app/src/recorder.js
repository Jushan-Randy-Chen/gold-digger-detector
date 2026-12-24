// Records the stage canvas to a file the browser can encode (WebM preferred).
const TYPES = ['video/webm;codecs=vp9', 'video/webm', 'video/mp4'];

export class Recorder {
  constructor(canvas) { this.canvas = canvas; this.rec = null; }

  static get supported() {
    return !!HTMLCanvasElement.prototype.captureStream && 'MediaRecorder' in window;
  }

  get active() { return !!this.rec; }

  start() {
    const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t)), chunks = [];
    const stream = this.canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 14e6 });
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType }));
      a.href = url;
      a.download = `gold-digger-detector-${Date.now()}.${rec.mimeType.includes('mp4') ? 'mp4' : 'webm'}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    };
    rec.start(1000);
    this.rec = rec;
  }

  stop() { this.rec?.stop(); this.rec = null; }
}
