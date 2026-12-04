import type { CoastlineConfig } from '../types/map';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [40, 30, 20];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export interface CoastlineCache {
  outerCanvas: HTMLCanvasElement; // Baked outer landmass drop-shadow + coastal glow + water ripples (UNDER land)
  outlineCanvas: HTMLCanvasElement; // Crisp ink outline + inner bevel (OVER land)
}

/**
 * Signed Chamfer distance field coastline engine.
 * Bakes outer drop-shadow, coastal shallow glow, concentric shoreline ripples,
 * crisp inked coastline stroke, and inner shore bevel in ONE pass (~4ms at 0.5x, ~1.5ms at 0.28x).
 */
export function renderCoastlineLayers(
  maskCanvas: HTMLCanvasElement,
  config: CoastlineConfig,
  scaleFactor = 0.5
): CoastlineCache {
  // Cap working grid so even 4K maps compute coastlines in <12ms interactively
  const maxDim = scaleFactor >= 0.99 ? 2048 : 1100;
  const rawW = Math.round(maskCanvas.width * scaleFactor);
  const rawH = Math.round(maskCanvas.height * scaleFactor);
  const clampRatio = Math.min(1, maxDim / Math.max(rawW, rawH));
  const w = Math.max(64, Math.round(rawW * clampRatio));
  const h = Math.max(64, Math.round(rawH * clampRatio));
  const effScale = w / maskCanvas.width;

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = w;
  sampleCanvas.height = h;
  const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true })!;
  sCtx.drawImage(maskCanvas, 0, 0, w, h);
  const src = sCtx.getImageData(0, 0, w, h).data;

  const size = w * h;
  const INF = 1e6;
  const distOut = new Float32Array(size);
  const distIn = new Float32Array(size);

  for (let i = 0; i < size; i++) {
    const isLand = src[i * 4 + 3] >= 128;
    distOut[i] = isLand ? 0 : INF;
    distIn[i] = isLand ? INF : 0;
  }

  const D1 = 1.0;
  const D2 = 1.4142;

  const chamfer = (d: Float32Array) => {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      const prevRow = (y - 1) * w;
      for (let x = 0; x < w; x++) {
        const idx = row + x;
        let v = d[idx];
        if (v === 0) continue;
        if (x > 0 && d[idx - 1] + D1 < v) v = d[idx - 1] + D1;
        if (y > 0) {
          if (d[prevRow + x] + D1 < v) v = d[prevRow + x] + D1;
          if (x > 0 && d[prevRow + x - 1] + D2 < v) v = d[prevRow + x - 1] + D2;
          if (x < w - 1 && d[prevRow + x + 1] + D2 < v) v = d[prevRow + x + 1] + D2;
        }
        d[idx] = v;
      }
    }
    for (let y = h - 1; y >= 0; y--) {
      const row = y * w;
      const nextRow = (y + 1) * w;
      for (let x = w - 1; x >= 0; x--) {
        const idx = row + x;
        let v = d[idx];
        if (v === 0) continue;
        if (x < w - 1 && d[idx + 1] + D1 < v) v = d[idx + 1] + D1;
        if (y < h - 1) {
          if (d[nextRow + x] + D1 < v) v = d[nextRow + x] + D1;
          if (x < w - 1 && d[nextRow + x + 1] + D2 < v) v = d[nextRow + x + 1] + D2;
          if (x > 0 && d[nextRow + x - 1] + D2 < v) v = d[nextRow + x - 1] + D2;
        }
        d[idx] = v;
      }
    }
  };

  chamfer(distOut);
  chamfer(distIn);

  const outerCanvas = document.createElement('canvas');
  outerCanvas.width = w;
  outerCanvas.height = h;
  const oCtx = outerCanvas.getContext('2d')!;
  const outerImg = oCtx.createImageData(w, h);
  const oData = outerImg.data;

  const outlineCanvas = document.createElement('canvas');
  outlineCanvas.width = w;
  outlineCanvas.height = h;
  const lCtx = outlineCanvas.getContext('2d')!;
  const lineImg = lCtx.createImageData(w, h);
  const lData = lineImg.data;

  const [glowR, glowG, glowB] = hexToRgb(config.coastalGlowColor);
  const [ripR, ripG, ripB] = hexToRgb(config.rippleColor);
  const [outR, outG, outB] = hexToRgb(config.outlineColor);
  const [inR, inG, inB] = hexToRgb(config.innerShadowColor);

  const shadowRadius = Math.max(2, 9 * effScale);
  const glowRadius = 26 * effScale;
  const rippleSpacing = Math.max(2.5, config.rippleSpacing * effScale);
  const rippleCount = config.rippleEnabled ? config.rippleCount : 0;
  const outlineHalf = Math.max(0.65, config.outlineWidth * effScale * 0.55);
  const innerRadius = 11 * effScale;
  const rippleThickness = Math.max(0.65, 1.05 * effScale);

  for (let i = 0; i < size; i++) {
    const idx4 = i * 4;
    const dO = distOut[i];
    const dI = distIn[i];

    // 1. Outer layer: coastal glow + baked subtle drop-shadow + concentric ripples
    if (dO > 0) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0;

      if (config.coastalGlowOpacity > 0 && dO < glowRadius) {
        const t = 1 - dO / glowRadius;
        a = t * t * config.coastalGlowOpacity;
        r = glowR;
        g = glowG;
        b = glowB;
      }

      // Baked subtle coastal drop-shadow (eliminates expensive Canvas2D shadowBlur!)
      if (dO < shadowRadius) {
        const st = 1 - dO / shadowRadius;
        const shA = st * st * 0.28;
        const outA = shA + a * (1 - shA);
        if (outA > 0) {
          r = (18 * shA + r * a * (1 - shA)) / outA;
          g = (12 * shA + g * a * (1 - shA)) / outA;
          b = (6 * shA + b * a * (1 - shA)) / outA;
          a = outA;
        }
      }

      if (rippleCount > 0) {
        const maxRipDist = rippleSpacing * (rippleCount + 0.6);
        if (dO > 1.5 * effScale && dO < maxRipDist) {
          for (let k = 1; k <= rippleCount; k++) {
            const target = k * rippleSpacing + 2 * effScale;
            const diff = Math.abs(dO - target);
            if (diff < rippleThickness) {
              const fade = 1 - (k - 1) / (rippleCount + 0.45);
              const lineA = (1 - diff / rippleThickness) * 0.58 * fade;
              const outA = lineA + a * (1 - lineA);
              if (outA > 0) {
                r = (ripR * lineA + r * a * (1 - lineA)) / outA;
                g = (ripG * lineA + g * a * (1 - lineA)) / outA;
                b = (ripB * lineA + b * a * (1 - lineA)) / outA;
                a = outA;
              }
              break;
            }
          }
        }
      }

      if (a > 0.004) {
        oData[idx4] = Math.round(r);
        oData[idx4 + 1] = Math.round(g);
        oData[idx4 + 2] = Math.round(b);
        oData[idx4 + 3] = Math.min(255, Math.round(a * 255));
      }
    }

    // 2. Outline + Inner coastal bevel
    let lr = 0,
      lg = 0,
      lb = 0,
      la = 0;

    if (dI > 0 && dI < innerRadius && config.innerShadowOpacity > 0) {
      const t = 1 - dI / innerRadius;
      la = t * t * config.innerShadowOpacity;
      lr = inR;
      lg = inG;
      lb = inB;
    }

    const edgeDist = dO === 0 ? dI : dO;
    if (edgeDist <= outlineHalf + 0.9) {
      const strokeA = Math.max(0, Math.min(1, outlineHalf + 0.9 - edgeDist)) * 0.92;
      const outA = strokeA + la * (1 - strokeA);
      if (outA > 0) {
        lr = (outR * strokeA + lr * la * (1 - strokeA)) / outA;
        lg = (outG * strokeA + lg * la * (1 - strokeA)) / outA;
        lb = (outB * strokeA + lb * la * (1 - strokeA)) / outA;
        la = outA;
      }
    }

    if (la > 0.004) {
      lData[idx4] = Math.round(lr);
      lData[idx4 + 1] = Math.round(lg);
      lData[idx4 + 2] = Math.round(lb);
      lData[idx4 + 3] = Math.min(255, Math.round(la * 255));
    }
  }

  oCtx.putImageData(outerImg, 0, 0);
  lCtx.putImageData(lineImg, 0, 0);

  return { outerCanvas, outlineCanvas };
}
