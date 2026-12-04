import { BUILTIN_STAMPS, TEXTURE_ASSETS } from '../assets/catalog';
import type {
  CoastlineConfig,
  EffectsConfig,
  LayerVisibility,
  MapMeta,
  PathObject,
  Point,
  SelectionItem,
  StampAsset,
  StampInstance,
  TextObject,
} from '../types/map';
import { assetManager } from './assetLoader';
import type { CoastlineCache } from './coastline';

export interface RenderContextData {
  meta: MapMeta;
  coastline: CoastlineConfig;
  effects: EffectsConfig;
  layers: LayerVisibility;
  stamps: StampInstance[];
  paths: PathObject[];
  texts: TextObject[];
  customAssets: StampAsset[];
  maskCanvas: HTMLCanvasElement;
  landPaintCanvas: HTMLCanvasElement;
  oceanPaintCanvas: HTMLCanvasElement;
  coastlineCache: CoastlineCache | null;
  activePathDraft?: {
    kind: PathObject['kind'];
    points: Point[];
    width: number;
    color: string;
    opacity: number;
    dashed: boolean;
    tapered: boolean;
    terrainLock?: PathObject['terrainLock'];
  } | null;
  liveTransform?: {
    ids: Set<string>;
    dx: number;
    dy: number;
    scaleFactor: number;
    rotateDelta: number;
    pivot: Point;
  } | null;
}

// Reusable scratch canvases for zero-GC 60fps compositing
let scratchLandCanvas: HTMLCanvasElement | null = null;
let scratchPathCanvas: HTMLCanvasElement | null = null;
let cachedBaseOcean: { canvas: HTMLCanvasElement; texId: string; w: number; h: number } | null = null;
let cachedBaseLand: { canvas: HTMLCanvasElement; texId: string; w: number; h: number } | null = null;

function getScratchCanvas(
  ref: 'land' | 'path',
  w: number,
  h: number
): HTMLCanvasElement {
  let c = ref === 'land' ? scratchLandCanvas : scratchPathCanvas;
  if (!c) {
    c = document.createElement('canvas');
    if (ref === 'land') scratchLandCanvas = c;
    else scratchPathCanvas = c;
  }
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

function getBaseTextureCanvas(
  slot: 'ocean' | 'land',
  textureId: string,
  w: number,
  h: number,
  fallbackColor: string
): HTMLCanvasElement {
  const existing = slot === 'ocean' ? cachedBaseOcean : cachedBaseLand;
  const texAsset = TEXTURE_ASSETS.find((t) => t.id === textureId);
  const img = texAsset ? assetManager.getImage(texAsset.src) : null;
  const key = img ? `${textureId}_loaded` : `${textureId}_fallback`;

  if (existing && existing.texId === key && existing.w === w && existing.h === h) {
    return existing.canvas;
  }
  const c = existing ? existing.canvas : document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  if (img) {
    const pattern = ctx.createPattern(img, 'repeat');
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, w, h);
    }
  } else {
    ctx.fillStyle = texAsset?.previewColor || fallbackColor;
    ctx.fillRect(0, 0, w, h);
  }
  const entry = { canvas: c, texId: key, w, h };
  if (slot === 'ocean') cachedBaseOcean = entry;
  else cachedBaseLand = entry;
  return c;
}

/**
 * Renders ONLY the terrain base (Ocean + Rhumb + Coastline Outer + Clipped Landmass + Coastline Outline)
 * into a cached offscreen canvas. Only called when mask/paint/coastline/textures change!
 */
export function renderTerrainCache(
  targetCanvas: HTMLCanvasElement,
  meta: MapMeta,
  coastline: CoastlineConfig,
  effects: EffectsConfig,
  layers: LayerVisibility,
  maskCanvas: HTMLCanvasElement,
  landPaintCanvas: HTMLCanvasElement,
  oceanPaintCanvas: HTMLCanvasElement,
  coastlineCache: CoastlineCache | null
) {
  const { width: w, height: h } = meta;
  if (targetCanvas.width !== w || targetCanvas.height !== h) {
    targetCanvas.width = w;
    targetCanvas.height = h;
  }
  const ctx = targetCanvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // 1. Ocean (pre-tiled cached blit!)
  if (layers.ocean) {
    const baseOcean = getBaseTextureCanvas('ocean', meta.baseOceanTexture, w, h, '#4d7788');
    ctx.drawImage(baseOcean, 0, 0);
    ctx.drawImage(oceanPaintCanvas, 0, 0);
  } else {
    ctx.fillStyle = '#181a1e';
    ctx.fillRect(0, 0, w, h);
  }

  // 2. Rhumb Lines
  if (effects.rhumbLines && layers.ocean) {
    drawRhumbLines(ctx, w, h, effects.rhumbOpacity);
  }

  // 3. Outer Coastline (Glow + Baked Drop-Shadow + Concentric Ripples)
  if (layers.coastline && coastline.enabled && coastlineCache) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(coastlineCache.outerCanvas, 0, 0, w, h);
  }

  // 4. Clipped Landmass
  if (layers.landmass) {
    const scratch = getScratchCanvas('land', w, h);
    const sCtx = scratch.getContext('2d')!;
    sCtx.clearRect(0, 0, w, h);
    sCtx.globalCompositeOperation = 'source-over';
    const baseLand = getBaseTextureCanvas('land', meta.baseLandTexture, w, h, '#dec89b');
    sCtx.drawImage(baseLand, 0, 0);
    sCtx.drawImage(landPaintCanvas, 0, 0);
    sCtx.globalCompositeOperation = 'destination-in';
    sCtx.drawImage(maskCanvas, 0, 0);
    sCtx.globalCompositeOperation = 'source-over';

    ctx.drawImage(scratch, 0, 0);
  }

  // 5. Inked Coastline Outline + Inner Bevel
  if (layers.coastline && coastline.enabled && coastlineCache) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(coastlineCache.outlineCanvas, 0, 0, w, h);
  }
}

/**
 * Ultra-fast dirty-rectangle update into terrainCacheCanvas during live Mask / Brush strokes!
 * Touches only the ~160x160 painted region instead of all 2.3M–8.3M pixels (~95x faster!).
 */
export function updateTerrainDirtyRect(
  targetCanvas: HTMLCanvasElement,
  rectX: number,
  rectY: number,
  rectW: number,
  rectH: number,
  meta: MapMeta,
  layers: LayerVisibility,
  maskCanvas: HTMLCanvasElement,
  landPaintCanvas: HTMLCanvasElement,
  oceanPaintCanvas: HTMLCanvasElement
) {
  const { width: w, height: h } = meta;
  const x = Math.max(0, Math.floor(rectX));
  const y = Math.max(0, Math.floor(rectY));
  const x2 = Math.min(w, Math.ceil(rectX + rectW));
  const y2 = Math.min(h, Math.ceil(rectY + rectH));
  const dw = x2 - x;
  const dh = y2 - y;
  if (dw <= 0 || dh <= 0) return;

  const ctx = targetCanvas.getContext('2d')!;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, dw, dh);
  ctx.clip();

  // Ocean sub-rect
  if (layers.ocean) {
    const baseOcean = getBaseTextureCanvas('ocean', meta.baseOceanTexture, w, h, '#4d7788');
    ctx.drawImage(baseOcean, x, y, dw, dh, x, y, dw, dh);
    ctx.drawImage(oceanPaintCanvas, x, y, dw, dh, x, y, dw, dh);
  } else {
    ctx.fillStyle = '#181a1e';
    ctx.fillRect(x, y, dw, dh);
  }

  // Land sub-rect clipped to maskCanvas
  if (layers.landmass) {
    const scratch = getScratchCanvas('land', w, h);
    const sCtx = scratch.getContext('2d')!;
    sCtx.clearRect(x, y, dw, dh);
    sCtx.globalCompositeOperation = 'source-over';
    const baseLand = getBaseTextureCanvas('land', meta.baseLandTexture, w, h, '#dec89b');
    sCtx.drawImage(baseLand, x, y, dw, dh, x, y, dw, dh);
    sCtx.drawImage(landPaintCanvas, x, y, dw, dh, x, y, dw, dh);
    sCtx.globalCompositeOperation = 'destination-in';
    sCtx.drawImage(maskCanvas, x, y, dw, dh, x, y, dw, dh);
    sCtx.globalCompositeOperation = 'source-over';

    ctx.drawImage(scratch, x, y, dw, dh, x, y, dw, dh);
  }

  ctx.restore();
}

/**
 * Renders static top overlay (Grid + Vignette + Frame) into a cached transparent canvas
 * so moving/placing stamps never redraws grid lines or ornate vector frames!
 */
export function renderStaticOverlayCache(
  targetCanvas: HTMLCanvasElement,
  meta: MapMeta,
  effects: EffectsConfig,
  layers: LayerVisibility
) {
  const { width: w, height: h } = meta;
  if (targetCanvas.width !== w || targetCanvas.height !== h) {
    targetCanvas.width = w;
    targetCanvas.height = h;
  }
  const ctx = targetCanvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  if (layers.grid) {
    drawGridOverlay(ctx, w, h, effects);
  }

  // Vignette
  if (effects.vignetteStrength > 0.01) {
    ctx.save();
    const cx = w / 2;
    const cy = h / 2;
    const rInner = Math.min(w, h) * 0.36;
    const rOuter = Math.hypot(cx, cy) * 1.04;
    const grad = ctx.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
    grad.addColorStop(0, 'rgba(24, 15, 8, 0)');
    grad.addColorStop(0.68, `rgba(28, 18, 9, ${effects.vignetteStrength * 0.18})`);
    grad.addColorStop(1, `rgba(18, 11, 5, ${effects.vignetteStrength * 0.72})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  if (layers.frame) {
    drawCartographyFrame(
      ctx,
      w,
      h,
      effects.frameStyle,
      effects.frameColor || '#c9a050',
      effects.frameThickness ?? 1
    );
  }
}

export function sampleSmoothSpline(points: Point[], segmentsPerSpan = 7): Point[] {
  if (points.length < 3) return points;
  const result: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    for (let s = 0; s < segmentsPerSpan; s++) {
      const t = s / segmentsPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      result.push({ x, y });
    }
  }
  result.push(points[points.length - 1]);
  return result;
}

function transformPoint(pt: Point, lt: NonNullable<RenderContextData['liveTransform']>): Point {
  let x = pt.x - lt.pivot.x;
  let y = pt.y - lt.pivot.y;
  if (lt.scaleFactor !== 1) {
    x *= lt.scaleFactor;
    y *= lt.scaleFactor;
  }
  if (lt.rotateDelta !== 0) {
    const rad = (lt.rotateDelta * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const rx = x * c - y * s;
    const ry = x * s + y * c;
    x = rx;
    y = ry;
  }
  return { x: x + lt.pivot.x + lt.dx, y: y + lt.pivot.y + lt.dy };
}

function drawPathObject(ctx: CanvasRenderingContext2D, pathObj: PathObject) {
  if (pathObj.points.length < 2) return;
  const pts = sampleSmoothSpline(pathObj.points, 6);

  ctx.save();
  ctx.globalAlpha = pathObj.opacity;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (pathObj.kind === 'river') {
    if (pathObj.tapered && pts.length > 2) {
      for (let i = 0; i < pts.length - 1; i++) {
        const progress = i / (pts.length - 1);
        const segW = pathObj.width * (0.3 + 0.95 * progress);
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
        ctx.strokeStyle = 'rgba(30, 42, 48, 0.55)';
        ctx.lineWidth = segW + 2.5;
        ctx.stroke();
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const progress = i / (pts.length - 1);
        const segW = pathObj.width * (0.3 + 0.95 * progress);
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
        ctx.strokeStyle = pathObj.color;
        ctx.lineWidth = segW;
        ctx.stroke();
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const progress = i / (pts.length - 1);
        const segW = Math.max(0.8, pathObj.width * (0.3 + 0.95 * progress) * 0.28);
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
        ctx.strokeStyle = 'rgba(218, 240, 246, 0.38)';
        ctx.lineWidth = segW;
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.strokeStyle = 'rgba(30, 42, 48, 0.55)';
      ctx.lineWidth = pathObj.width + 2.5;
      ctx.stroke();
      ctx.strokeStyle = pathObj.color;
      ctx.lineWidth = pathObj.width;
      ctx.stroke();
    }
  } else if (pathObj.kind === 'border') {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);

    ctx.save();
    ctx.globalAlpha = pathObj.opacity * 0.24;
    ctx.strokeStyle = pathObj.color;
    ctx.lineWidth = pathObj.width * 3.4;
    ctx.stroke();
    ctx.restore();

    if (pathObj.dashed) {
      ctx.setLineDash([pathObj.width * 2.8, pathObj.width * 1.8]);
    }
    ctx.strokeStyle = pathObj.color;
    ctx.lineWidth = pathObj.width;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);

    if (pathObj.dashed) {
      ctx.setLineDash(
        pathObj.kind === 'sea_route'
          ? [pathObj.width * 1.6, pathObj.width * 2.6]
          : [pathObj.width * 2.4, pathObj.width * 1.6]
      );
    }
    ctx.save();
    ctx.strokeStyle =
      pathObj.kind === 'sea_route'
        ? 'rgba(20, 32, 42, 0.35)'
        : 'rgba(240, 224, 190, 0.45)';
    ctx.lineWidth = pathObj.width + 2.2;
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = pathObj.color;
    ctx.lineWidth = pathObj.width;
    ctx.stroke();
  }

  ctx.restore();
}

export function getStampDimensions(
  stamp: StampInstance,
  allAssets: StampAsset[]
): { width: number; height: number; anchorY: number; img: HTMLImageElement | null } {
  const asset = allAssets.find((a) => a.id === stamp.assetId);
  const src = stamp.customSrc || asset?.src || '';
  const img = src ? assetManager.getImage(src) : null;
  const baseW = img ? img.naturalWidth : 240;
  const baseH = img ? img.naturalHeight : 240;
  return {
    width: baseW * stamp.scale,
    height: baseH * stamp.scale,
    anchorY: asset?.anchorY ?? 0.72,
    img,
  };
}

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  cx: number;
  cy: number;
  width: number;
  height: number;
}

export function getObjectBounds(
  item: SelectionItem,
  stamps: StampInstance[],
  texts: TextObject[],
  paths: PathObject[],
  allAssets: StampAsset[]
): BoundingBox | null {
  if (item.kind === 'stamp') {
    const st = stamps.find((s) => s.id === item.id);
    if (!st) return null;
    const dim = getStampDimensions(st, allAssets);
    const minX = st.x - dim.width / 2;
    const minY = st.y - dim.height * dim.anchorY;
    const maxX = minX + dim.width;
    const maxY = minY + dim.height;
    return {
      minX,
      minY,
      maxX,
      maxY,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      width: dim.width,
      height: dim.height,
    };
  }
  if (item.kind === 'text') {
    const tx = texts.find((t) => t.id === item.id);
    if (!tx) return null;
    const estW = Math.max(70, tx.text.length * (tx.fontSize * 0.62 + tx.letterSpacing));
    const estH = tx.fontSize * (tx.preset === 'banner' ? 1.9 : 1.35);
    const minX = tx.x - estW / 2 - 8;
    const minY = tx.y - estH / 2 - 4;
    const maxX = tx.x + estW / 2 + 8;
    const maxY = tx.y + estH / 2 + 4;
    return {
      minX,
      minY,
      maxX,
      maxY,
      cx: tx.x,
      cy: tx.y,
      width: maxX - minX,
      height: maxY - minY,
    };
  }
  if (item.kind === 'path') {
    const p = paths.find((pt) => pt.id === item.id);
    if (!p || p.points.length === 0) return null;
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (const pt of p.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
    const pad = Math.max(8, p.width);
    minX -= pad;
    minY -= pad;
    maxX += pad;
    maxY += pad;
    return {
      minX,
      minY,
      maxX,
      maxY,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      width: maxX - minX,
      height: maxY - minY,
    };
  }
  return null;
}

export function computeSelectionBounds(
  selection: SelectionItem[],
  stamps: StampInstance[],
  texts: TextObject[],
  paths: PathObject[],
  allAssets: StampAsset[]
): BoundingBox | null {
  if (selection.length === 0) return null;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  let found = false;
  for (const item of selection) {
    const b = getObjectBounds(item, stamps, texts, paths, allAssets);
    if (!b) continue;
    found = true;
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  if (!found) return null;
  return {
    minX,
    minY,
    maxX,
    maxY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    width: maxX - minX,
    height: maxY - minY,
  };
}

function drawCurvedOrStraightText(ctx: CanvasRenderingContext2D, t: TextObject) {
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate((t.rotation * Math.PI) / 180);
  ctx.globalAlpha = t.opacity;

  const fontStyle = `${t.italic ? 'italic ' : ''}${t.bold ? '700 ' : '500 '}${t.fontSize}px "${t.fontFamily}", Georgia, serif`;
  ctx.font = fontStyle;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const chars = Array.from(t.text);
  const charWidths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    charWidths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * t.letterSpacing;

  if (t.preset === 'banner') {
    const padX = Math.max(28, t.fontSize * 1.1);
    const padY = Math.max(12, t.fontSize * 0.46);
    const bw = totalWidth + padX * 2;
    const bh = t.fontSize + padY * 2;
    const hw = bw / 2;
    const hh = bh / 2;

    ctx.save();
    ctx.fillStyle = '#c8aa76';
    ctx.strokeStyle = '#3d2817';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(-hw + 6, -hh + 6);
    ctx.lineTo(-hw - 22, -hh + 10);
    ctx.lineTo(-hw - 12, 4);
    ctx.lineTo(-hw - 22, hh + 6);
    ctx.lineTo(-hw + 8, hh + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(hw - 6, -hh + 6);
    ctx.lineTo(hw + 22, -hh + 10);
    ctx.lineTo(hw + 12, 4);
    ctx.lineTo(hw + 22, hh + 6);
    ctx.lineTo(hw - 8, hh + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const grad = ctx.createLinearGradient(0, -hh, 0, hh);
    grad.addColorStop(0, '#f2e0ba');
    grad.addColorStop(0.5, '#e6ce9e');
    grad.addColorStop(1, '#d3b680');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, bw, bh, 6);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(78, 50, 26, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-hw + 5, -hh + 5, bw - 10, bh - 10, 4);
    ctx.stroke();
    ctx.restore();
  }

  const drawSingleChar = (ch: string, x: number, y: number, angle = 0) => {
    ctx.save();
    ctx.translate(x, y);
    if (angle !== 0) ctx.rotate(angle);
    if (t.strokeWidth > 0) {
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.strokeStyle = t.strokeColor;
      ctx.lineWidth = t.strokeWidth * 2;
      ctx.strokeText(ch, 0, 0);
    }
    ctx.fillStyle = t.color;
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  };

  if (Math.abs(t.arc) < 1 || totalWidth < 4) {
    let cursorX = -totalWidth / 2;
    for (let i = 0; i < chars.length; i++) {
      const cw = charWidths[i];
      drawSingleChar(chars[i], cursorX + cw / 2, 0, 0);
      cursorX += cw + t.letterSpacing;
    }
  } else {
    const arcRad = (t.arc * Math.PI) / 180;
    const radius = totalWidth / arcRad;
    let cursor = -totalWidth / 2;
    for (let i = 0; i < chars.length; i++) {
      const cw = charWidths[i];
      const mid = cursor + cw / 2;
      const theta = mid / radius;
      const px = Math.sin(theta) * radius;
      const py = radius - Math.cos(theta) * radius;
      drawSingleChar(chars[i], px, py, theta);
      cursor += cw + t.letterSpacing;
    }
  }

  ctx.restore();
}

function drawRhumbLines(ctx: CanvasRenderingContext2D, w: number, h: number, opacity: number) {
  ctx.save();
  ctx.strokeStyle = `rgba(42, 30, 18, ${opacity})`;
  ctx.lineWidth = 0.85;

  const hubs = [
    { x: w * 0.14, y: h * 0.8 },
    { x: w * 0.86, y: h * 0.22 },
  ];
  const diag = Math.hypot(w, h) * 1.2;

  for (const hub of hubs) {
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(hub.x + Math.cos(angle) * diag, hub.y + Math.sin(angle) * diag);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, 26, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGridOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  effects: EffectsConfig
) {
  if (effects.gridType === 'none') return;
  const size = Math.max(24, effects.gridSize);

  ctx.save();
  ctx.strokeStyle = effects.gridColor;
  ctx.globalAlpha = effects.gridOpacity;
  ctx.lineWidth = 1;

  if (effects.gridType === 'square') {
    ctx.beginPath();
    for (let x = size; x < w; x += size) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = size; y < h; y += size) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  } else if (effects.gridType === 'hex') {
    const r = size * 0.58;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);
    ctx.beginPath();
    for (let col = -1; col * dx < w + r; col++) {
      for (let row = -1; row * dy < h + dy; row++) {
        const cx = col * dx;
        const cy = row * dy + (col % 2 !== 0 ? dy / 2 : 0);
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k;
          const px = cx + r * Math.cos(a);
          const py = cy + r * Math.sin(a);
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawCartographyFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  style: EffectsConfig['frameStyle'],
  accentColor: string,
  thicknessScale: number
) {
  if (style === 'none') return;
  const scale = Math.max(0.5, Math.min(2, thicknessScale));
  const baseUnit = Math.min(w, h) * 0.022 * scale;
  const m = Math.round(baseUnit);
  const ink = '#24170c';

  ctx.save();

  if (style === 'classic') {
    const gap = Math.max(5, Math.round(baseUnit * 0.32));
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3 * scale;
    ctx.strokeRect(m, m, w - m * 2, h - m * 2);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.4 * scale;
    ctx.strokeRect(m + gap, m + gap, w - (m + gap) * 2, h - (m + gap) * 2);
  } else if (style === 'ornate') {
    const band = Math.max(10, Math.round(baseUnit * 0.54));
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6 * scale;
    ctx.strokeRect(m, m, w - m * 2, h - m * 2);
    ctx.strokeRect(m + band, m + band, w - (m + band) * 2, h - (m + band) * 2);

    const segLen = 64 * scale;
    const drawBandTicks = (x1: number, y1: number, len: number, horizontal: boolean) => {
      const count = Math.max(4, Math.floor(len / segLen));
      const step = len / count;
      for (let i = 0; i < count; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(36, 23, 12, 0.82)' : accentColor;
        if (horizontal) ctx.fillRect(x1 + i * step, y1, step, band);
        else ctx.fillRect(x1, y1 + i * step, band, step);
      }
    };
    drawBandTicks(m + band, m, w - (m + band) * 2, true);
    drawBandTicks(m + band, h - m - band, w - (m + band) * 2, true);
    drawBandTicks(m, m + band, h - (m + band) * 2, false);
    drawBandTicks(w - m - band, m + band, h - (m + band) * 2, false);

    const corners = [
      [m, m],
      [w - m - band, m],
      [m, h - m - band],
      [w - m - band, h - m - band],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillStyle = accentColor;
      ctx.fillRect(cx, cy, band, band);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6 * scale;
      ctx.strokeRect(cx, cy, band, band);
      const mx = cx + band / 2;
      const my = cy + band / 2;
      const r = band * 0.28;
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.moveTo(mx, my - r);
      ctx.lineTo(mx + r, my);
      ctx.lineTo(mx, my + r);
      ctx.lineTo(mx - r, my);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'royal_filigree') {
    const band = Math.max(14, Math.round(baseUnit * 0.65));
    // Solid dark mat edge around map
    ctx.strokeStyle = 'rgba(26, 18, 11, 0.88)';
    ctx.lineWidth = band;
    ctx.strokeRect(m + band / 2, m + band / 2, w - (m + band / 2) * 2, h - (m + band / 2) * 2);

    // Double gold filigree lines
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2.4 * scale;
    ctx.strokeRect(m, m, w - m * 2, h - m * 2);
    ctx.lineWidth = 1.6 * scale;
    ctx.strokeRect(m + band, m + band, w - (m + band) * 2, h - (m + band) * 2);
    ctx.strokeStyle = `${accentColor}aa`;
    ctx.lineWidth = 1 * scale;
    ctx.strokeRect(m + band + 6 * scale, m + band + 6 * scale, w - (m + band + 6 * scale) * 2, h - (m + band + 6 * scale) * 2);

    // Corner ornamental medallions & flourishes
    const r = band * 1.15;
    const cornerCenters = [
      [m + band / 2, m + band / 2],
      [w - m - band / 2, m + band / 2],
      [m + band / 2, h - m - band / 2],
      [w - m - band / 2, h - m - band / 2],
    ];
    for (const [cx, cy] of cornerCenters) {
      ctx.fillStyle = '#24170c';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 2.2 * scale;
      ctx.stroke();

      // 8-point star inside corner medallion
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        const rad = i % 2 === 0 ? r * 0.72 : r * 0.28;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'compass_atlas') {
    const band = Math.max(20, Math.round(baseUnit * 0.92));
    // Parchment-tinted degree strip
    ctx.fillStyle = 'rgba(232, 216, 184, 0.86)';
    ctx.fillRect(0, 0, w, band);
    ctx.fillRect(0, h - band, w, band);
    ctx.fillRect(0, 0, band, h);
    ctx.fillRect(w - band, 0, band, h);

    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2 * scale;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.strokeRect(band, band, w - band * 2, h - band * 2);

    // Degree ticks + coordinates
    ctx.fillStyle = ink;
    ctx.font = `600 ${Math.max(10, Math.round(band * 0.44))}px "Cinzel", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const lonTicks = 8;
    for (let i = 1; i < lonTicks; i++) {
      const x = band + ((w - band * 2) * i) / lonTicks;
      const deg = Math.round((i / lonTicks - 0.5) * 180);
      const label = deg === 0 ? '0°' : `${Math.abs(deg)}°${deg < 0 ? 'B' : 'D'}`;
      ctx.beginPath();
      ctx.moveTo(x, band - 6);
      ctx.lineTo(x, band);
      ctx.moveTo(x, h - band);
      ctx.lineTo(x, h - band + 6);
      ctx.stroke();
      ctx.fillText(label, x, band * 0.48);
      ctx.fillText(label, x, h - band * 0.48);
    }

    const latTicks = 6;
    for (let i = 1; i < latTicks; i++) {
      const y = band + ((h - band * 2) * i) / latTicks;
      const deg = Math.round((0.5 - i / latTicks) * 120);
      const label = deg === 0 ? '0°' : `${Math.abs(deg)}°${deg > 0 ? 'K' : 'G'}`;
      ctx.beginPath();
      ctx.moveTo(band - 6, y);
      ctx.lineTo(band, y);
      ctx.moveTo(w - band, y);
      ctx.lineTo(w - band + 6, y);
      ctx.stroke();
      ctx.save();
      ctx.translate(band * 0.48, y);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(label, 0, 0);
      ctx.restore();
      ctx.save();
      ctx.translate(w - band * 0.48, y);
      ctx.rotate(Math.PI / 2);
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }

    // Cardinal direction badges at 4 midpoints
    const cardinals: [string, number, number][] = [
      ['K', w / 2, band / 2],
      ['G', w / 2, h - band / 2],
      ['B', band / 2, h / 2],
      ['D', w - band / 2, h / 2],
    ];
    for (const [ch, cx, cy] of cardinals) {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(cx, cy, band * 0.46, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = accentColor;
      ctx.font = `700 ${Math.max(11, Math.round(band * 0.5))}px "Cinzel", Georgia, serif`;
      ctx.fillText(ch, cx, cy + 1);
    }
  } else if (style === 'woodcut') {
    const band = Math.max(14, Math.round(baseUnit * 0.68));
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3 * scale;
    ctx.strokeRect(m, m, w - m * 2, h - m * 2);
    ctx.strokeRect(m + band, m + band, w - (m + band) * 2, h - (m + band) * 2);

    // Repeating diamond chain inside the band
    const step = band * 1.15;
    const drawDiamondRow = (x1: number, y1: number, len: number, horizontal: boolean) => {
      const count = Math.max(4, Math.floor(len / step));
      const actual = len / count;
      for (let i = 0; i < count; i++) {
        const cx = horizontal ? x1 + (i + 0.5) * actual : x1 + band / 2;
        const cy = horizontal ? y1 + band / 2 : y1 + (i + 0.5) * actual;
        const rx = horizontal ? actual * 0.42 : band * 0.36;
        const ry = horizontal ? band * 0.36 : actual * 0.42;
        ctx.fillStyle = i % 2 === 0 ? accentColor : 'rgba(38, 25, 14, 0.72)';
        ctx.beginPath();
        ctx.moveTo(cx, cy - ry);
        ctx.lineTo(cx + rx, cy);
        ctx.lineTo(cx, cy + ry);
        ctx.lineTo(cx - rx, cy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    };
    drawDiamondRow(m + band, m, w - (m + band) * 2, true);
    drawDiamondRow(m + band, h - m - band, w - (m + band) * 2, true);
    drawDiamondRow(m, m + band, h - (m + band) * 2, false);
    drawDiamondRow(w - m - band, m + band, h - (m + band) * 2, false);
  } else if (style === 'parchment_torn') {
    // Organic deckled / burned aged manuscript edge
    const edgeW = Math.max(18, Math.round(baseUnit * 1.15));
    const step = 18;
    const wave = (i: number, seed: number) =>
      Math.sin(i * 0.65 + seed) * 0.45 + Math.cos(i * 1.7 + seed * 2) * 0.3 + Math.sin(i * 3.1) * 0.25;

    ctx.beginPath();
    ctx.rect(0, 0, w, h);

    // Inner organic cutout (drawn counter-clockwise for even-odd fill)
    const pts: Point[] = [];
    for (let x = edgeW; x <= w - edgeW; x += step) {
      pts.push({ x, y: edgeW + wave(x * 0.04, 1.1) * edgeW * 0.42 });
    }
    for (let y = edgeW; y <= h - edgeW; y += step) {
      pts.push({ x: w - edgeW - wave(y * 0.04, 2.3) * edgeW * 0.42, y });
    }
    for (let x = w - edgeW; x >= edgeW; x -= step) {
      pts.push({ x, y: h - edgeW - wave(x * 0.04, 3.7) * edgeW * 0.42 });
    }
    for (let y = h - edgeW; y >= edgeW; y -= step) {
      pts.push({ x: edgeW + wave(y * 0.04, 5.1) * edgeW * 0.42, y });
    }

    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();

    ctx.fillStyle = '#14110e';
    ctx.fill('evenodd');

    // Warm scorched sepia rim along torn edge
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(72, 42, 18, 0.72)';
    ctx.lineWidth = 7 * scale;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(32, 18, 8, 0.9)';
    ctx.lineWidth = 2.2 * scale;
    ctx.stroke();
  }

  ctx.restore();
}

function drawColorFilters(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  effects: EffectsConfig
) {
  if (effects.paperGrainOpacity > 0.005) {
    const parchImg = assetManager.getImage('assets/textures/parchment.png');
    if (parchImg) {
      ctx.save();
      ctx.globalAlpha = effects.paperGrainOpacity;
      ctx.globalCompositeOperation = 'multiply';
      const pat = ctx.createPattern(parchImg, 'repeat');
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }
  }

  if (effects.filterPreset === 'parchment') {
    ctx.save();
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle = 'rgba(182, 148, 98, 0.5)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = 'rgba(238, 222, 188, 0.24)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else if (effects.filterPreset === 'grimdark') {
    ctx.save();
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = 'rgba(90, 90, 90, 0.45)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = 'rgba(155, 162, 178, 0.28)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else if (effects.filterPreset === 'vintage') {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = 'rgba(196, 152, 82, 0.34)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else if (effects.filterPreset === 'classic') {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = 'rgba(235, 208, 156, 0.14)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

function drawPathsWithTerrainLocks(
  ctx: CanvasRenderingContext2D,
  list: PathObject[],
  maskCanvas: HTMLCanvasElement,
  w: number,
  h: number,
  lt: RenderContextData['liveTransform']
) {
  if (list.length === 0) return;

  const prep = (p: PathObject): PathObject =>
    lt && lt.ids.has(p.id)
      ? { ...p, points: p.points.map((pt) => transformPoint(pt, lt)) }
      : p;

  const freePaths: PathObject[] = [];
  const landPaths: PathObject[] = [];
  const seaPaths: PathObject[] = [];

  for (const p of list) {
    if (p.terrainLock === 'land') landPaths.push(prep(p));
    else if (p.terrainLock === 'sea') seaPaths.push(prep(p));
    else freePaths.push(prep(p));
  }

  // 1. Free paths
  for (const p of freePaths) drawPathObject(ctx, p);

  // 2. Strictly Land-Locked paths (clipped pixel-exact to landmass mask!)
  if (landPaths.length > 0) {
    const scratch = getScratchCanvas('path', w, h);
    const sCtx = scratch.getContext('2d')!;
    sCtx.clearRect(0, 0, w, h);
    sCtx.globalCompositeOperation = 'source-over';
    for (const p of landPaths) drawPathObject(sCtx, p);
    sCtx.globalCompositeOperation = 'destination-in';
    sCtx.drawImage(maskCanvas, 0, 0, w, h);
    sCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(scratch, 0, 0);
  }

  // 3. Strictly Sea-Locked paths (clipped pixel-exact to ocean!)
  if (seaPaths.length > 0) {
    const scratch = getScratchCanvas('path', w, h);
    const sCtx = scratch.getContext('2d')!;
    sCtx.clearRect(0, 0, w, h);
    sCtx.globalCompositeOperation = 'source-over';
    for (const p of seaPaths) drawPathObject(sCtx, p);
    sCtx.globalCompositeOperation = 'destination-out';
    sCtx.drawImage(maskCanvas, 0, 0, w, h);
    sCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(scratch, 0, 0);
  }
}

/**
 * Fast layered scene compositor.
 * When `applyFiltersInCanvas = false` (live interactive mode), expensive CPU software-readback
 * blend modes (soft-light/color/multiply grain) are offloaded to GPU CSS filters -> locked 60-120fps!
 * When `applyFiltersInCanvas = true` (PNG/JPG export), all filters are baked pixel-exact.
 */
export function renderMapScene(
  ctx: CanvasRenderingContext2D,
  data: RenderContextData,
  terrainCache?: HTMLCanvasElement | null,
  overlayCache?: HTMLCanvasElement | null,
  applyFiltersInCanvas = false
) {
  const { width: w, height: h } = data.meta;
  const allAssets = [...BUILTIN_STAMPS, ...data.customAssets];
  const lt = data.liveTransform;

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  // 1. TERRAIN (Cached GPU blit or direct render for export)
  if (terrainCache && terrainCache.width === w && terrainCache.height === h) {
    ctx.drawImage(terrainCache, 0, 0);
  } else {
    const temp = document.createElement('canvas');
    renderTerrainCache(
      temp,
      data.meta,
      data.coastline,
      data.effects,
      data.layers,
      data.maskCanvas,
      data.landPaintCanvas,
      data.oceanPaintCanvas,
      data.coastlineCache
    );
    ctx.drawImage(temp, 0, 0);
  }

  // 2. RIVERS (respecting Sadece Kara / Sadece Deniz mask clips!)
  if (data.layers.rivers) {
    const rivers = data.paths.filter((p) => p.kind === 'river');
    if (data.activePathDraft && data.activePathDraft.kind === 'river') {
      rivers.push({ id: '__draft', ...data.activePathDraft });
    }
    drawPathsWithTerrainLocks(ctx, rivers, data.maskCanvas, w, h, lt);
  }

  // 3. ROADS, SEA LANES & BORDERS (respecting Sadece Kara / Sadece Deniz mask clips!)
  if (data.layers.paths) {
    const nonRivers = data.paths.filter((p) => p.kind !== 'river');
    if (data.activePathDraft && data.activePathDraft.kind !== 'river') {
      nonRivers.push({ id: '__draft', ...data.activePathDraft });
    }
    drawPathsWithTerrainLocks(ctx, nonRivers, data.maskCanvas, w, h, lt);
  }

  // 4. STAMPS (Y-sorted for isometric depth)
  if (data.layers.stamps) {
    const renderedStamps =
      lt && lt.ids.size > 0
        ? data.stamps.map((st) => {
            if (!lt.ids.has(st.id)) return st;
            const np = transformPoint({ x: st.x, y: st.y }, lt);
            return {
              ...st,
              x: np.x,
              y: np.y,
              scale: Math.max(0.05, st.scale * lt.scaleFactor),
              rotation: st.rotation + lt.rotateDelta,
            };
          })
        : data.stamps;

    const sorted = [...renderedStamps].sort((a, b) => a.y - b.y);
    for (const st of sorted) {
      const dim = getStampDimensions(st, allAssets);
      if (!dim.img) continue;
      ctx.save();
      ctx.translate(st.x, st.y);
      ctx.rotate((st.rotation * Math.PI) / 180);
      if (st.flipX) ctx.scale(-1, 1);
      ctx.globalAlpha = st.opacity;
      ctx.globalCompositeOperation = st.blendMode;
      ctx.drawImage(dim.img, -dim.width / 2, -dim.height * dim.anchorY, dim.width, dim.height);
      ctx.restore();
    }
  }

  // 5. LABELS
  if (data.layers.labels) {
    for (const t of data.texts) {
      if (lt && lt.ids.has(t.id)) {
        const np = transformPoint({ x: t.x, y: t.y }, lt);
        drawCurvedOrStraightText(ctx, {
          ...t,
          x: np.x,
          y: np.y,
          fontSize: Math.max(8, Math.round(t.fontSize * lt.scaleFactor)),
          rotation: t.rotation + lt.rotateDelta,
        });
      } else {
        drawCurvedOrStraightText(ctx, t);
      }
    }
  }

  // 6. COLOR GRADING & PAPER GRAIN (baked in export; GPU-composited via CSS in live studio!)
  if (applyFiltersInCanvas) {
    drawColorFilters(ctx, w, h, data.effects);
  }

  // 7. STATIC OVERLAY (Grid + Vignette + Cartography Frame — cached GPU blit!)
  if (overlayCache && overlayCache.width === w && overlayCache.height === h) {
    ctx.drawImage(overlayCache, 0, 0);
  } else {
    const tempOverlay = document.createElement('canvas');
    renderStaticOverlayCache(tempOverlay, data.meta, data.effects, data.layers);
    ctx.drawImage(tempOverlay, 0, 0);
  }

  ctx.restore();
}
