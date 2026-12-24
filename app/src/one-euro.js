// Adapted from SuperHappycat/lookat-we, src/oneEuro.ts (MIT, see README).
function alpha(cutoff, dt) {
  return 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
}

export class OneEuroFilter {
  constructor({ minCutoff = 0.5, beta = 0.6, dCutoff = 1 } = {}) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.reset();
  }

  filter(value, tSec) {
    if (this.t === null) this.x = value;
    else {
      const dt = Math.max(0.001, tSec - this.t);
      const velocity = (value - this.x) / dt;
      this.dx += alpha(this.dCutoff, dt) * (velocity - this.dx);
      const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
      this.x += alpha(cutoff, dt) * (value - this.x);
    }
    this.t = tSec;
    return this.x;
  }

  reset() {
    this.x = this.t = null;
    this.dx = 0;
  }
}
