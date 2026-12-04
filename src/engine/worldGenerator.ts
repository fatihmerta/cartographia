import { TEXTURE_ASSETS } from '../assets/catalog';
import type { Lang } from '../i18n/translations';
import type {
  PathObject,
  StampInstance,
  TextObject,
  WorldGenOptions,
} from '../types/map';
import { assetManager } from './assetLoader';
import { Noise2D, SeededRandom } from './noise';

export interface GeneratedWorldResult {
  stamps: StampInstance[];
  paths: PathObject[];
  texts: TextObject[];
}

const KINGDOM_NAMES_TR = [
  'VALORIA İMPARATORLUĞU',
  'KARADEMİR KRALLIĞI',
  'AURELIA DÜKLÜĞÜ',
  'KUZEYDİYAR',
  'KUMTANRI SULTANLIĞI',
  'ZÜMRÜT KONSEYİ',
];

const KINGDOM_NAMES_EN = [
  'VALORIA EMPIRE',
  'IRONHOLD KINGDOM',
  'DUCHY OF AURELIA',
  'THE NORTHLANDS',
  'SUNSPIRE SULTANATE',
  'EMERALD CONCLAVE',
];

const OCEAN_NAMES_TR = [
  'KADİM OKYANUS',
  'ZÜMRÜT DENİZİ',
  'FIRTINA KÖRFEZİ',
  'EJDERHA BOĞAZI',
];

const OCEAN_NAMES_EN = [
  'THE ANCIENT OCEAN',
  'EMERALD SEA',
  'STORM BAY',
  'DRAGON STRAIT',
];

const CITY_NAMES_TR = [
  'Altınkale',
  'Gümüşliman',
  'Demirgeçit',
  'Kuzeyburç',
  'Aygöl',
  'Güneşhisar',
  'Taşköprü',
  'Kızılvadi',
];

const CITY_NAMES_EN = [
  'Goldkeep',
  'Silverport',
  'Irongate',
  'Northwatch',
  'Moonlake',
  'Sunspire',
  'Stonebridge',
  'Redvale',
];

function paintBiomeBlob(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  textureId: string,
  opacity: number
) {
  const tex = TEXTURE_ASSETS.find((t) => t.id === textureId);
  const img = tex ? assetManager.getImage(tex.src) : null;
  ctx.save();
  ctx.globalAlpha = opacity;

  const grad = ctx.createRadialGradient(x, y, radius * 0.25, x, y, radius);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');

  // Use a tiny offscreen mask for soft biome blending
  const d = Math.ceil(radius * 2);
  const off = document.createElement('canvas');
  off.width = d;
  off.height = d;
  const oCtx = off.getContext('2d')!;
  if (img) {
    const pat = oCtx.createPattern(img, 'repeat');
    if (pat) {
      oCtx.translate(-(x - radius), -(y - radius));
      oCtx.fillStyle = pat;
      oCtx.fillRect(x - radius, y - radius, d, d);
      oCtx.setTransform(1, 0, 0, 1, 0, 0);
    }
  } else {
    oCtx.fillStyle = tex?.previewColor || '#7b8f55';
    oCtx.fillRect(0, 0, d, d);
  }
  oCtx.globalCompositeOperation = 'destination-in';
  const g2 = oCtx.createRadialGradient(radius, radius, radius * 0.2, radius, radius, radius);
  g2.addColorStop(0, 'rgba(0,0,0,1)');
  g2.addColorStop(1, 'rgba(0,0,0,0)');
  oCtx.fillStyle = g2;
  oCtx.fillRect(0, 0, d, d);

  ctx.drawImage(off, x - radius, y - radius);
  ctx.restore();
}

/**
 * Generates an organic medieval fantasy world onto maskCanvas, landPaintCanvas, oceanPaintCanvas
 * and optionally populates realistic mountains, forests, settlements, ships, compass, and labels.
 */
export function generateProceduralWorld(
  maskCanvas: HTMLCanvasElement,
  landPaintCanvas: HTMLCanvasElement,
  oceanPaintCanvas: HTMLCanvasElement,
  options: WorldGenOptions,
  lang: Lang = 'tr'
): GeneratedWorldResult {
  const KINGDOM_NAMES = lang === 'en' ? KINGDOM_NAMES_EN : KINGDOM_NAMES_TR;
  const OCEAN_NAMES = lang === 'en' ? OCEAN_NAMES_EN : OCEAN_NAMES_TR;
  const CITY_NAMES = lang === 'en' ? CITY_NAMES_EN : CITY_NAMES_TR;
  const w = maskCanvas.width;
  const h = maskCanvas.height;
  const rng = new SeededRandom(options.seed);
  const elevNoise = new Noise2D(options.seed);
  const moistNoise = new Noise2D(options.seed + 7919);
  const warpNoise = new Noise2D(options.seed + 3571);

  // Compute elevation on a 0.5x grid for fast generation (~35ms) and smooth upscaling
  const gw = Math.round(w * 0.5);
  const gh = Math.round(h * 0.5);
  const elevField = new Float32Array(gw * gh);
  const moistField = new Float32Array(gw * gh);

  const maskImgCanvas = document.createElement('canvas');
  maskImgCanvas.width = gw;
  maskImgCanvas.height = gh;
  const mCtx = maskImgCanvas.getContext('2d')!;
  const imgData = mCtx.createImageData(gw, gh);
  const pixels = imgData.data;

  const baseFreq =
    options.preset === 'archipelago'
      ? 4.8
      : options.preset === 'pangea'
        ? 2.2
        : 3.1;

  for (let y = 0; y < gh; y++) {
    const ny = y / gh; // 0..1
    const cy = (ny - 0.5) * 2; // -1..1
    for (let x = 0; x < gw; x++) {
      const nx = x / gw;
      const cx = (nx - 0.5) * 2;

      // Domain warping for natural sinuous peninsulas & fjords
      const wx = warpNoise.fbm(nx * 3.5, ny * 3.5, 3) * 0.28 * options.roughness;
      const wy = warpNoise.fbm(nx * 3.5 + 19.3, ny * 3.5 - 7.1, 3) * 0.28 * options.roughness;

      const raw = elevNoise.fbm(
        (nx + wx) * baseFreq * (w / h),
        (ny + wy) * baseFreq,
        6,
        2.12,
        0.48 + options.roughness * 0.08
      );
      let e = raw * 0.72 + 0.5; // normalize ~0..1

      // Edge falloff so continents stay framed nicely inside the map border
      const edgeX = Math.max(0, Math.abs(cx) - 0.72) / 0.28;
      const edgeY = Math.max(0, Math.abs(cy) - 0.68) / 0.32;
      const borderFalloff = Math.min(1, Math.hypot(edgeX, edgeY));
      e -= borderFalloff * borderFalloff * 0.55;

      // Preset macro-shaping
      if (options.preset === 'pangea') {
        const d = Math.hypot(cx * 0.9, cy * 1.1);
        e += (0.62 - d) * 0.42;
      } else if (options.preset === 'continents') {
        const d1 = Math.hypot((nx - 0.3) * 2.2, (ny - 0.46) * 2.1);
        const d2 = Math.hypot((nx - 0.72) * 2.1, (ny - 0.54) * 2.1);
        const boost = Math.max(0, 0.75 - Math.min(d1, d2)) * 0.42;
        e += boost;
      } else if (options.preset === 'twin_continents') {
        const d1 = Math.hypot((nx - 0.26) * 2.5, (ny - 0.5) * 1.9);
        const d2 = Math.hypot((nx - 0.74) * 2.5, (ny - 0.5) * 1.9);
        const channel = Math.exp(-Math.pow((nx - 0.5) * 7, 2)) * 0.35;
        e += Math.max(0, 0.72 - Math.min(d1, d2)) * 0.48 - channel;
      } else if (options.preset === 'inland_sea') {
        const dCenter = Math.hypot(cx * 0.95, cy * 1.1);
        const ring = Math.exp(-Math.pow((dCenter - 0.55) * 3.1, 2));
        const seaDip = Math.exp(-Math.pow(dCenter * 3.2, 2)) * 0.45;
        e += ring * 0.38 - seaDip;
      } else if (options.preset === 'archipelago') {
        const d = Math.hypot(cx * 0.85, cy * 0.95);
        e += (0.55 - d) * 0.22 - 0.04;
      }

      const idx = y * gw + x;
      elevField[idx] = e;
      moistField[idx] =
        moistNoise.fbm(nx * 4.2 + 11, ny * 4.2 - 5, 4) * 0.7 + 0.5;

      const isLand = e > options.seaLevel;
      const p4 = idx * 4;
      if (isLand) {
        // Slight crisp anti-aliased edge
        const alpha = Math.min(255, Math.round(((e - options.seaLevel) / 0.014) * 255));
        pixels[p4] = 255;
        pixels[p4 + 1] = 255;
        pixels[p4 + 2] = 255;
        pixels[p4 + 3] = Math.max(180, alpha);
      }
    }
  }

  mCtx.putImageData(imgData, 0, 0);

  // Draw mask to full-res maskCanvas
  const maskCtx = maskCanvas.getContext('2d')!;
  maskCtx.clearRect(0, 0, w, h);
  maskCtx.imageSmoothingEnabled = true;
  maskCtx.drawImage(maskImgCanvas, 0, 0, w, h);

  // Clear paint canvases
  const landCtx = landPaintCanvas.getContext('2d')!;
  landCtx.clearRect(0, 0, w, h);
  const oceanCtx = oceanPaintCanvas.getContext('2d')!;
  oceanCtx.clearRect(0, 0, w, h);

  // Optional auto-biome painting
  if (options.autoBiomes) {
    // Deep ocean darkening far from continents
    if (options.style === 'fantasy') {
      for (let i = 0; i < 40; i++) {
        const rx = rng.range(0.05, 0.95) * w;
        const ry = rng.range(0.05, 0.95) * h;
        const gx = Math.min(gw - 1, Math.floor((rx / w) * gw));
        const gy = Math.min(gh - 1, Math.floor((ry / h) * gh));
        const e = elevField[gy * gw + gx];
        if (e < options.seaLevel - 0.14) {
          paintBiomeBlob(oceanCtx, rx, ry, rng.range(140, 260), 'deep_ocean', 0.45);
        }
      }
    }

    // Paint organic biome patches across land
    const step = 64;
    for (let y = step / 2; y < h; y += step) {
      for (let x = step / 2; x < w; x += step) {
        const jx = x + rng.range(-24, 24);
        const jy = y + rng.range(-24, 24);
        const gx = Math.max(0, Math.min(gw - 1, Math.floor((jx / w) * gw)));
        const gy = Math.max(0, Math.min(gh - 1, Math.floor((jy / h) * gh)));
        const e = elevField[gy * gw + gx];
        if (e <= options.seaLevel) continue;

        const m = moistField[gy * gw + gx];
        const lat = Math.abs(jy / h - 0.5) * 2; // 0 = equator, 1 = poles

        let texId = options.style === 'parchment' ? 'parchment' : 'grassland';
        let alpha = options.style === 'parchment' ? 0.32 : 0.72;

        if (lat > 0.76) {
          texId = 'snow';
          alpha = options.style === 'parchment' ? 0.45 : 0.85;
        } else if (e > options.seaLevel + 0.25) {
          texId = 'highlands';
          alpha = options.style === 'parchment' ? 0.35 : 0.7;
        } else if (lat < 0.3 && m < 0.44) {
          texId = 'desert';
          alpha = options.style === 'parchment' ? 0.42 : 0.8;
        } else if (m > 0.58) {
          texId = 'forest_floor';
          alpha = options.style === 'parchment' ? 0.26 : 0.65;
        } else if (m < 0.38 && lat > 0.42) {
          texId = 'autumn_plains';
          alpha = options.style === 'parchment' ? 0.28 : 0.62;
        }

        paintBiomeBlob(landCtx, jx, jy, rng.range(72, 130), texId, alpha);
      }
    }
  }

  const stamps: StampInstance[] = [];
  const paths: PathObject[] = [];
  const texts: TextObject[] = [];

  if (!options.autoStamps) {
    return { stamps, paths, texts };
  }

  const isOccupied = (x: number, y: number, minDist: number) =>
    stamps.some((s) => Math.hypot(s.x - x, s.y - y) < minDist);

  const sampleElev = (x: number, y: number) => {
    const gx = Math.max(0, Math.min(gw - 1, Math.floor((x / w) * gw)));
    const gy = Math.max(0, Math.min(gh - 1, Math.floor((y / h) * gh)));
    return elevField[gy * gw + gx];
  };
  const sampleMoist = (x: number, y: number) => {
    const gx = Math.max(0, Math.min(gw - 1, Math.floor((x / w) * gw)));
    const gy = Math.max(0, Math.min(gh - 1, Math.floor((y / h) * gh)));
    return moistField[gy * gw + gx];
  };

  let idCounter = 1;
  const uid = (prefix: string) => `${prefix}_${options.seed}_${idCounter++}`;
  const isParchment = options.style === 'parchment';
  const blendMode = 'source-over';

  // 1. Place Mountain Ranges on high elevation ridges
  for (let i = 0; i < 220; i++) {
    const x = rng.range(w * 0.08, w * 0.92);
    const y = rng.range(h * 0.1, h * 0.9);
    const e = sampleElev(x, y);
    if (e > options.seaLevel + 0.2 && !isOccupied(x, y, 54)) {
      const lat = Math.abs(y / h - 0.5) * 2;
      let assetId = isParchment ? 'parch_mountain_range' : 'mountain_rocky_cluster';
      if (isParchment) {
        assetId = e > options.seaLevel + 0.27 ? 'parch_mountain_range' : 'parch_lone_peak';
      } else {
        if (lat > 0.72) assetId = 'glacier_peaks';
        else if (e > options.seaLevel + 0.28) assetId = 'mountain_snow_range';
        else if (rng.next() < 0.08) assetId = 'mountain_volcano';
        else if (rng.next() < 0.35) assetId = 'highland_ridge';
      }

      stamps.push({
        id: uid('st'),
        assetId,
        x,
        y,
        scale: rng.range(0.32, 0.46),
        rotation: 0,
        flipX: rng.next() > 0.5,
        opacity: 0.96,
        blendMode,
      });
    }
  }

  // 2. Place Forests & Hills across mid-elevation land
  for (let i = 0; i < 320; i++) {
    const x = rng.range(w * 0.08, w * 0.92);
    const y = rng.range(h * 0.1, h * 0.9);
    const e = sampleElev(x, y);
    const m = sampleMoist(x, y);
    if (e > options.seaLevel + 0.045 && e <= options.seaLevel + 0.2 && !isOccupied(x, y, 48)) {
      const lat = Math.abs(y / h - 0.5) * 2;
      let assetId: string | null = null;
      if (isParchment) {
        if (m > 0.55) assetId = rng.next() > 0.45 ? 'parch_pine_forest' : 'parch_deciduous_woods';
        else if (e > options.seaLevel + 0.13 && rng.next() < 0.55) assetId = 'parch_hills';
      } else {
        if (lat > 0.74 && m > 0.45) assetId = 'forest_winter_pine';
        else if (lat < 0.28 && m < 0.4) assetId = rng.next() < 0.35 ? 'desert_mesa' : 'desert_oasis';
        else if (m > 0.58) assetId = rng.next() > 0.45 ? 'forest_pine' : 'forest_oak';
        else if (m > 0.48 && rng.next() < 0.35) assetId = 'forest_autumn';
        else if (e > options.seaLevel + 0.14 && rng.next() < 0.45) assetId = 'hills_green';
      }

      if (assetId) {
        stamps.push({
          id: uid('st'),
          assetId,
          x,
          y,
          scale: rng.range(0.24, 0.34),
          rotation: 0,
          flipX: rng.next() > 0.5,
          opacity: 0.95,
          blendMode,
        });
      }
    }
  }

  // 3. Place Key Settlements
  const placedCities: { x: number; y: number; name: string }[] = [];
  for (let i = 0; i < 160 && placedCities.length < 6; i++) {
    const x = rng.range(w * 0.12, w * 0.88);
    const y = rng.range(h * 0.16, h * 0.84);
    const e = sampleElev(x, y);
    const m = sampleMoist(x, y);
    if (
      e > options.seaLevel + 0.035 &&
      e < options.seaLevel + 0.2 &&
      !isOccupied(x, y, 110) &&
      placedCities.every((c) => Math.hypot(c.x - x, c.y - y) > 220)
    ) {
      const lat = Math.abs(y / h - 0.5) * 2;
      const isCoastal = e < options.seaLevel + 0.075;
      let assetId = isParchment ? 'parch_castle' : 'town_walled';
      if (isParchment) {
        if (placedCities.length === 0) assetId = 'parch_walled_city';
        else if (rng.next() < 0.35) assetId = 'parch_village';
        else if (rng.next() < 0.2) assetId = 'parch_ruins';
        else assetId = 'parch_castle';
      } else {
        if (placedCities.length === 0) assetId = 'city_capital';
        else if (isCoastal) assetId = 'port_harbor';
        else if (lat < 0.3 && m < 0.45) assetId = 'desert_city';
        else if (m > 0.58 && rng.next() < 0.5) assetId = 'elven_citadel';
        else assetId = rng.next() > 0.5 ? 'castle_fortress' : 'town_walled';
      }

      stamps.push({
        id: uid('st'),
        assetId,
        x,
        y,
        scale: assetId === 'city_capital' || assetId === 'parch_walled_city' ? 0.38 : 0.32,
        rotation: 0,
        flipX: false,
        opacity: 1,
        blendMode,
      });

      const cityName = CITY_NAMES[placedCities.length % CITY_NAMES.length];
      placedCities.push({ x, y, name: cityName });

      texts.push({
        id: uid('txt'),
        text: cityName,
        x,
        y: y + 32,
        fontFamily: 'Cinzel',
        fontSize: 17,
        color: '#2a1a0e',
        strokeColor: '#f5ebd3',
        strokeWidth: 3.5,
        letterSpacing: 1.5,
        arc: 0,
        rotation: 0,
        preset: 'city',
        bold: true,
        italic: false,
        opacity: 0.95,
      });
    }
  }

  // 4. Connect nearby cities with a medieval Trade Road
  if (placedCities.length >= 2) {
    const c0 = placedCities[0];
    let nearest = placedCities[1];
    let bestD = Infinity;
    for (let i = 1; i < placedCities.length; i++) {
      const d = Math.hypot(placedCities[i].x - c0.x, placedCities[i].y - c0.y);
      if (d < bestD) {
        bestD = d;
        nearest = placedCities[i];
      }
    }
    if (bestD < w * 0.42) {
      const mx = (c0.x + nearest.x) / 2 + rng.range(-35, 35);
      const my = (c0.y + nearest.y) / 2 + rng.range(-35, 35);
      if (sampleElev(mx, my) > options.seaLevel) {
        paths.push({
          id: uid('path'),
          kind: 'road',
          points: [
            { x: c0.x, y: c0.y + 8 },
            { x: mx, y: my },
            { x: nearest.x, y: nearest.y + 8 },
          ],
          width: 3,
          color: '#5a3a1e',
          opacity: 0.78,
          dashed: true,
          tapered: false,
        });
      }
    }
  }

  // 5. Place Nautical Ships & Sea Monster on open ocean
  let seaPlaced = 0;
  const seaAssets = isParchment
    ? ['parch_galleon', 'parch_sea_serpent', 'parch_zephyr_wind']
    : ['ship_galleon', 'ship_viking', 'sea_serpent'];
  for (let i = 0; i < 80 && seaPlaced < 3; i++) {
    const x = rng.range(w * 0.1, w * 0.9);
    const y = rng.range(h * 0.15, h * 0.85);
    const e = sampleElev(x, y);
    if (e < options.seaLevel - 0.12 && !isOccupied(x, y, 220)) {
      stamps.push({
        id: uid('st'),
        assetId: seaAssets[seaPlaced % seaAssets.length],
        x,
        y,
        scale: seaPlaced === 2 ? 0.34 : 0.29,
        rotation: 0,
        flipX: rng.next() > 0.5,
        opacity: 0.92,
        blendMode,
      });
      seaPlaced++;
    }
  }

  // 6. Place Compass Rose in bottom-left over water if possible
  const compassX = w * 0.11;
  const compassY = h * 0.82;
  stamps.push({
    id: uid('st'),
    assetId: isParchment ? 'parch_compass' : 'compass_rose',
    x: compassX,
    y: compassY,
    scale: 0.44,
    rotation: 0,
    flipX: false,
    opacity: 0.92,
    blendMode: 'source-over',
  });

  // 7. Place 1-2 Kingdom Labels & 1 Curved Ocean Label
  if (placedCities.length > 0) {
    texts.push({
      id: uid('txt'),
      text: KINGDOM_NAMES[Math.floor(rng.next() * KINGDOM_NAMES.length)],
      x: placedCities[0].x,
      y: Math.max(h * 0.15, placedCities[0].y - 78),
      fontFamily: 'Cinzel Decorative',
      fontSize: 30,
      color: '#2b180b',
      strokeColor: '#efe1c1',
      strokeWidth: 4.5,
      letterSpacing: 5,
      arc: 14,
      rotation: 0,
      preset: 'kingdom',
      bold: true,
      italic: false,
      opacity: 0.92,
    });
  }

  // Ocean Label in open water
  for (let i = 0; i < 50; i++) {
    const x = rng.range(w * 0.25, w * 0.82);
    const y = rng.range(h * 0.2, h * 0.82);
    if (sampleElev(x, y) < options.seaLevel - 0.12 && Math.hypot(x - compassX, y - compassY) > 220) {
      texts.push({
        id: uid('txt'),
        text: OCEAN_NAMES[Math.floor(rng.next() * OCEAN_NAMES.length)],
        x,
        y,
        fontFamily: 'Cormorant Garamond',
        fontSize: 28,
        color: options.style === 'parchment' ? '#3d2c1c' : '#e2d7be',
        strokeColor: options.style === 'parchment' ? '#e8d8b7' : '#1b313e',
        strokeWidth: 3.5,
        letterSpacing: 8,
        arc: -16,
        rotation: 0,
        preset: 'ocean',
        bold: false,
        italic: true,
        opacity: 0.84,
      });
      break;
    }
  }

  return { stamps, paths, texts };
}
