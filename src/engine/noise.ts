/**
 * Fast seeded 2D Value + Gradient Perlin Noise & fBm
 * Used for procedural fantasy world generation and organic Inkarnate coastline sculpting.
 */

export class SeededRandom {
  private s: number;
  constructor(seed: number) {
    this.s = (seed >>> 0) || 123456789;
  }
  next(): number {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }
}

export class Noise2D {
  private perm: Uint8Array;
  private gradX: Float32Array;
  private gradY: Float32Array;

  constructor(seed = 42) {
    const rng = new SeededRandom(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    this.perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];

    this.gradX = new Float32Array(256);
    this.gradY = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const a = rng.next() * Math.PI * 2;
      this.gradX[i] = Math.cos(a);
      this.gradY[i] = Math.sin(a);
    }
  }

  private fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  noise(x: number, y: number): number {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = this.fade(xf);
    const v = this.fade(yf);

    const aa = this.perm[this.perm[X] + Y];
    const ab = this.perm[this.perm[X] + Y + 1];
    const ba = this.perm[this.perm[X + 1] + Y];
    const bb = this.perm[this.perm[X + 1] + Y + 1];

    const dotAA = this.gradX[aa] * xf + this.gradY[aa] * yf;
    const dotBA = this.gradX[ba] * (xf - 1) + this.gradY[ba] * yf;
    const dotAB = this.gradX[ab] * xf + this.gradY[ab] * (yf - 1);
    const dotBB = this.gradX[bb] * (xf - 1) + this.gradY[bb] * (yf - 1);

    const x1 = dotAA + u * (dotBA - dotAA);
    const x2 = dotAB + u * (dotBB - dotAB);
    return x1 + v * (x2 - x1);
  }

  fbm(x: number, y: number, octaves = 5, lacunarity = 2.05, gain = 0.5): number {
    let sum = 0;
    let amp = 1;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += this.noise(x * freq, y * freq) * amp;
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm; // roughly [-0.7, 0.7]
  }
}

/**
 * Generates an organic jagged coastline brush polygon around (cx, cy)
 * using spatial noise so dragging along the coast produces cohesive Inkarnate landmasses.
 */
export function buildOrganicBrushPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  roughness: number,
  noise: Noise2D
) {
  const steps = Math.max(24, Math.min(72, Math.round(radius * 0.9)));
  const freq = 0.032;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    // Sample spatial noise in world coordinates so strokes seamlessly merge!
    const wx = cx + ca * radius;
    const wy = cy + sa * radius;
    const n1 = noise.fbm(wx * freq, wy * freq, 3, 2.2, 0.55);
    const n2 = noise.noise(wx * freq * 3.1 + 17, wy * freq * 3.1 - 11);
    const displacement = (n1 * 0.75 + n2 * 0.25) * roughness * 0.65;
    const r = Math.max(2, radius * (0.88 + displacement));
    const px = cx + ca * r;
    const py = cy + sa * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}
