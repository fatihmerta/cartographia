import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, FlipHorizontal2, Minus, Plus, Trash2 } from 'lucide-react';
import { BUILTIN_STAMPS, TEXTURE_ASSETS } from '../assets/catalog';
import { useI18n } from '../i18n/LanguageContext';
import { assetManager } from '../engine/assetLoader';
import type { CoastlineCache } from '../engine/coastline';
import { buildOrganicBrushPath, Noise2D } from '../engine/noise';
import {
  type BoundingBox,
  computeSelectionBounds,
  getObjectBounds,
  getStampDimensions,
  renderMapScene,
  renderStaticOverlayCache,
  renderTerrainCache,
  updateTerrainDirtyRect,
} from '../engine/renderer';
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
  TerrainLock,
  TextObject,
  ToolSettings,
  ToolType,
} from '../types/map';

interface MapCanvasProps {
  meta: MapMeta;
  coastline: CoastlineConfig;
  effects: EffectsConfig;
  layers: LayerVisibility;
  stamps: StampInstance[];
  paths: PathObject[];
  texts: TextObject[];
  customAssets: StampAsset[];
  activeTool: ToolType;
  settings: ToolSettings;
  maskCanvas: HTMLCanvasElement;
  landPaintCanvas: HTMLCanvasElement;
  oceanPaintCanvas: HTMLCanvasElement;
  coastlineCache: CoastlineCache | null;
  terrainVersion: number;
  sceneVersion: number;
  zoom: number;
  pan: Point;
  onChangeView: (zoom: number, pan: Point) => void;
  selection: SelectionItem[];
  onChangeSelection: (sel: SelectionItem[]) => void;
  onAddStamps: (newStamps: StampInstance[], commit?: boolean) => void;
  onCommitStampsHistory: () => void;
  onAddPath: (path: PathObject) => void;
  onAddText: (text: TextObject) => void;
  onCommitTransform: (
    ids: Set<string>,
    dx: number,
    dy: number,
    scaleFactor: number,
    rotateDelta: number,
    pivot: Point
  ) => void;
  onQuickFlipSelected: () => void;
  onQuickDuplicateSelected: () => void;
  onQuickDeleteSelected: () => void;
  onQuickScaleSelected: (factor: number) => void;
  onMaskStrokeEnd: () => void;
  onPaintStrokeEnd: () => void;
  onViewportResize?: (w: number, h: number) => void;
}

const brushNoise = new Noise2D(9187);
let brushDabCanvas: HTMLCanvasElement | null = null;
const patternCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasPattern>>();

function getCachedPattern(
  ctx: CanvasRenderingContext2D,
  texId: string,
  img: HTMLImageElement
): CanvasPattern | null {
  let map = patternCache.get(ctx);
  if (!map) {
    map = new Map();
    patternCache.set(ctx, map);
  }
  const hit = map.get(texId);
  if (hit) return hit;
  const pat = ctx.createPattern(img, 'repeat');
  if (pat) map.set(texId, pat);
  return pat;
}

function paintFeatheredTextureDab(
  targetCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  softness: number,
  opacity: number,
  textureId: string
) {
  const d = Math.max(4, Math.ceil(radius * 2));
  if (!brushDabCanvas) brushDabCanvas = document.createElement('canvas');
  if (brushDabCanvas.width < d || brushDabCanvas.height < d) {
    brushDabCanvas.width = Math.max(brushDabCanvas.width, d);
    brushDabCanvas.height = Math.max(brushDabCanvas.height, d);
  }
  const bCtx = brushDabCanvas.getContext('2d')!;
  bCtx.clearRect(0, 0, d, d);
  bCtx.globalCompositeOperation = 'source-over';

  const texAsset = TEXTURE_ASSETS.find((t) => t.id === textureId);
  const img = texAsset ? assetManager.getImage(texAsset.src) : null;
  if (img) {
    const pat = getCachedPattern(bCtx, textureId, img);
    if (pat) {
      bCtx.save();
      bCtx.translate(-(x - radius), -(y - radius));
      bCtx.fillStyle = pat;
      bCtx.fillRect(x - radius, y - radius, d, d);
      bCtx.restore();
    }
  } else {
    bCtx.fillStyle = texAsset?.previewColor || '#7b8f55';
    bCtx.fillRect(0, 0, d, d);
  }

  bCtx.globalCompositeOperation = 'destination-in';
  const innerStop = Math.max(0.02, 1 - softness);
  const grad = bCtx.createRadialGradient(
    radius,
    radius,
    radius * innerStop * 0.9,
    radius,
    radius,
    radius
  );
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  bCtx.fillStyle = grad;
  bCtx.fillRect(0, 0, d, d);
  bCtx.globalCompositeOperation = 'source-over';

  targetCtx.save();
  targetCtx.globalAlpha = opacity;
  targetCtx.drawImage(brushDabCanvas, 0, 0, d, d, x - radius, y - radius, d, d);
  targetCtx.restore();
}

function applyMaskDab(
  maskCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  roughness: number,
  shape: 'organic' | 'circle' | 'square',
  mode: 'add' | 'subtract'
) {
  maskCtx.save();
  maskCtx.globalCompositeOperation = mode === 'add' ? 'source-over' : 'destination-out';
  maskCtx.fillStyle = '#ffffff';
  const r = size / 2;

  if (shape === 'circle') {
    maskCtx.beginPath();
    maskCtx.arc(x, y, r, 0, Math.PI * 2);
    maskCtx.fill();
  } else if (shape === 'square') {
    maskCtx.fillRect(x - r, y - r, size, size);
  } else {
    buildOrganicBrushPath(maskCtx, x, y, r, roughness, brushNoise);
    maskCtx.fill();
  }
  maskCtx.restore();
}

function boxesIntersect(a: BoundingBox, b: BoundingBox): boolean {
  return !(a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY);
}

function getCssFilterForPreset(preset: EffectsConfig['filterPreset']): string {
  switch (preset) {
    case 'parchment':
      return 'sepia(0.46) saturate(0.76) contrast(0.97) brightness(1.02)';
    case 'grimdark':
      return 'saturate(0.55) contrast(1.08) brightness(0.9)';
    case 'vintage':
      return 'sepia(0.24) saturate(1.06) contrast(1.03)';
    case 'classic':
      return 'sepia(0.08) saturate(1.02)';
    default:
      return 'none';
  }
}

export const MapCanvas: React.FC<MapCanvasProps> = ({
  meta,
  coastline,
  effects,
  layers,
  stamps,
  paths,
  texts,
  customAssets,
  activeTool,
  settings,
  maskCanvas,
  landPaintCanvas,
  oceanPaintCanvas,
  coastlineCache,
  terrainVersion,
  sceneVersion,
  zoom,
  pan,
  onChangeView,
  selection,
  onChangeSelection,
  onAddStamps,
  onCommitStampsHistory,
  onAddPath,
  onAddText,
  onCommitTransform,
  onQuickFlipSelected,
  onQuickDuplicateSelected,
  onQuickDeleteSelected,
  onQuickScaleSelected,
  onMaskStrokeEnd,
  onPaintStrokeEnd,
  onViewportResize,
}) => {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement>(null);
  const coordsSpanRef = useRef<HTMLSpanElement>(null);

  const terrainCacheRef = useRef<HTMLCanvasElement>(document.createElement('canvas'));
  const overlayCacheRef = useRef<HTMLCanvasElement>(document.createElement('canvas'));

  // Fast O(1) land/sea lookup buffer synced whenever mask changes
  const maskAlphaRef = useRef<{ w: number; h: number; data: Uint8ClampedArray } | null>(null);

  const viewRef = useRef({ zoom, pan });
  const viewSyncTimerRef = useRef<number | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const [floatingBarPos, setFloatingBarPos] = useState<{ x: number; y: number } | null>(null);

  const cursorWorldRef = useRef<Point | null>(null);
  const marqueeRef = useRef<{ start: Point; end: Point; additive: boolean } | null>(null);
  const draftPathRef = useRef<Point[] | null>(null);
  const liveTransformRef = useRef<{
    ids: Set<string>;
    dx: number;
    dy: number;
    scaleFactor: number;
    rotateDelta: number;
    pivot: Point;
  } | null>(null);

  const dragRef = useRef<{
    type:
      | 'none'
      | 'pan'
      | 'mask'
      | 'brush'
      | 'scatter'
      | 'path'
      | 'move'
      | 'scale'
      | 'rotate'
      | 'marquee';
    startScreen: Point;
    startPan: Point;
    startWorld: Point;
    lastWorld: Point;
    lastScatter: Point;
    maskMode: 'add' | 'subtract';
    startBounds: BoundingBox | null;
    startDist: number;
    startAngle: number;
  }>({
    type: 'none',
    startScreen: { x: 0, y: 0 },
    startPan: { x: 0, y: 0 },
    startWorld: { x: 0, y: 0 },
    lastWorld: { x: 0, y: 0 },
    lastScatter: { x: 0, y: 0 },
    maskMode: 'add',
    startBounds: null,
    startDist: 1,
    startAngle: 0,
  });

  const propsRef = useRef({
    meta,
    coastline,
    effects,
    layers,
    stamps,
    paths,
    texts,
    customAssets,
    activeTool,
    settings,
    maskCanvas,
    landPaintCanvas,
    oceanPaintCanvas,
    coastlineCache,
    selection,
    spaceDown,
    onChangeView,
  });
  propsRef.current = {
    meta,
    coastline,
    effects,
    layers,
    stamps,
    paths,
    texts,
    customAssets,
    activeTool,
    settings,
    maskCanvas,
    landPaintCanvas,
    oceanPaintCanvas,
    coastlineCache,
    selection,
    spaceDown,
    onChangeView,
  };

  const sceneRafRef = useRef<number | null>(null);
  const hudRafRef = useRef<number | null>(null);

  const isPointOnLand = useCallback((x: number, y: number): boolean => {
    const cache = maskAlphaRef.current;
    if (!cache) return true;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= cache.w || iy >= cache.h) return false;
    return cache.data[(iy * cache.w + ix) * 4 + 3] >= 128;
  }, []);

  const matchesTerrainLock = useCallback(
    (x: number, y: number, lock: TerrainLock): boolean => {
      if (lock === 'any') return true;
      const land = isPointOnLand(x, y);
      return lock === 'land' ? land : !land;
    },
    [isPointOnLand]
  );

  const drawSceneNow = useCallback(() => {
    sceneRafRef.current = null;
    const p = propsRef.current;
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    if (canvas.width !== p.meta.width || canvas.height !== p.meta.height) {
      canvas.width = p.meta.width;
      canvas.height = p.meta.height;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderMapScene(
      ctx,
      {
        meta: p.meta,
        coastline: p.coastline,
        effects: p.effects,
        layers: p.layers,
        stamps: p.stamps,
        paths: p.paths,
        texts: p.texts,
        customAssets: p.customAssets,
        maskCanvas: p.maskCanvas,
        landPaintCanvas: p.landPaintCanvas,
        oceanPaintCanvas: p.oceanPaintCanvas,
        coastlineCache: p.coastlineCache,
        activePathDraft:
          draftPathRef.current && draftPathRef.current.length > 1
            ? {
                kind: p.settings.path.kind,
                points: draftPathRef.current,
                width: p.settings.path.width,
                color: p.settings.path.color,
                opacity: p.settings.path.opacity,
                dashed: p.settings.path.dashed,
                tapered: p.settings.path.tapered,
                terrainLock: p.settings.path.terrainLock,
              }
            : null,
        liveTransform: liveTransformRef.current,
      },
      terrainCacheRef.current,
      overlayCacheRef.current,
      false // Live studio mode: filters run on GPU via CSS (0.1ms!)
    );
  }, []);

  const scheduleSceneDraw = useCallback(() => {
    if (sceneRafRef.current === null) {
      sceneRafRef.current = requestAnimationFrame(drawSceneNow);
    }
  }, [drawSceneNow]);

  const drawHudNow = useCallback(() => {
    hudRafRef.current = null;
    const p = propsRef.current;
    const hud = hudCanvasRef.current;
    const container = containerRef.current;
    if (!hud || !container) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    if (hud.width !== Math.round(cw * dpr) || hud.height !== Math.round(ch * dpr)) {
      hud.width = Math.round(cw * dpr);
      hud.height = Math.round(ch * dpr);
    }

    const ctx = hud.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const { zoom: z, pan: vp } = viewRef.current;
    const toScreen = (pt: Point): Point => ({
      x: vp.x + pt.x * z,
      y: vp.y + pt.y * z,
    });

    // 1. Selection Bounding Box & Interactive Handles
    if (p.activeTool === 'select' && p.selection.length > 0) {
      const allAssets = [...BUILTIN_STAMPS, ...p.customAssets];
      const baseBounds = computeSelectionBounds(
        p.selection,
        p.stamps,
        p.texts,
        p.paths,
        allAssets
      );
      if (baseBounds) {
        const lt = liveTransformRef.current;
        const b = lt
          ? {
              minX: lt.pivot.x + (baseBounds.minX - lt.pivot.x) * lt.scaleFactor + lt.dx,
              minY: lt.pivot.y + (baseBounds.minY - lt.pivot.y) * lt.scaleFactor + lt.dy,
              maxX: lt.pivot.x + (baseBounds.maxX - lt.pivot.x) * lt.scaleFactor + lt.dx,
              maxY: lt.pivot.y + (baseBounds.maxY - lt.pivot.y) * lt.scaleFactor + lt.dy,
            }
          : baseBounds;

        const tl = toScreen({ x: b.minX, y: b.minY });
        const br = toScreen({ x: b.maxX, y: b.maxY });
        const bw = br.x - tl.x;
        const bh = br.y - tl.y;

        if (p.selection.length > 1 && !lt) {
          ctx.save();
          ctx.strokeStyle = 'rgba(217, 155, 56, 0.45)';
          ctx.lineWidth = 1;
          for (const item of p.selection) {
            const ib = getObjectBounds(item, p.stamps, p.texts, p.paths, allAssets);
            if (!ib) continue;
            const itl = toScreen({ x: ib.minX, y: ib.minY });
            const ibr = toScreen({ x: ib.maxX, y: ib.maxY });
            ctx.strokeRect(itl.x, itl.y, ibr.x - itl.x, ibr.y - itl.y);
          }
          ctx.restore();
        }

        ctx.save();
        ctx.strokeStyle = '#e5a93b';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(tl.x - 4, tl.y - 4, bw + 8, bh + 8);

        const topMidX = (tl.x + br.x) / 2;
        const topY = tl.y - 4;
        const rotY = topY - 24;
        ctx.beginPath();
        ctx.moveTo(topMidX, topY);
        ctx.lineTo(topMidX, rotY);
        ctx.stroke();

        ctx.fillStyle = '#1d1f23';
        ctx.strokeStyle = '#e5a93b';
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        ctx.arc(topMidX, rotY, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const corners = [
          [tl.x - 4, tl.y - 4],
          [br.x + 4, tl.y - 4],
          [tl.x - 4, br.y + 4],
          [br.x + 4, br.y + 4],
        ];
        for (const [cx, cy] of corners) {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#d99b38';
          ctx.lineWidth = 1.5;
          ctx.fillRect(cx - 4.5, cy - 4.5, 9, 9);
          ctx.strokeRect(cx - 4.5, cy - 4.5, 9, 9);
        }
        ctx.restore();
      }
    }

    // 2. Marquee Selection Box
    if (marqueeRef.current) {
      const a = toScreen(marqueeRef.current.start);
      const b = toScreen(marqueeRef.current.end);
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      const w = Math.abs(b.x - a.x);
      const h = Math.abs(b.y - a.y);
      ctx.save();
      ctx.fillStyle = 'rgba(217, 155, 56, 0.14)';
      ctx.strokeStyle = '#e5a93b';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([5, 3]);
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }

    // 3. Tool Cursor Preview
    const cwPt = cursorWorldRef.current;
    if (!cwPt || p.spaceDown || p.activeTool === 'pan' || dragRef.current.type === 'pan') return;

    const sp = toScreen(cwPt);
    if (p.activeTool === 'mask') {
      const sr = (p.settings.mask.size / 2) * z;
      ctx.save();
      ctx.strokeStyle = p.settings.mask.mode === 'add' ? '#e5a93b' : '#e85d52';
      ctx.fillStyle =
        p.settings.mask.mode === 'add'
          ? 'rgba(229, 169, 59, 0.12)'
          : 'rgba(232, 93, 82, 0.12)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 3]);
      if (p.settings.mask.shape === 'square') {
        ctx.fillRect(sp.x - sr, sp.y - sr, sr * 2, sr * 2);
        ctx.strokeRect(sp.x - sr, sp.y - sr, sr * 2, sr * 2);
      } else {
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    } else if (p.activeTool === 'brush') {
      const sr = (p.settings.brush.size / 2) * z;
      ctx.save();
      ctx.strokeStyle =
        p.settings.brush.target === 'land' ? '#e5a93b' : '#58b4d1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (p.activeTool === 'path') {
      const allowed = matchesTerrainLock(cwPt.x, cwPt.y, p.settings.path.terrainLock);
      ctx.save();
      ctx.strokeStyle = allowed ? '#e5a93b' : '#e85d52';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, Math.max(5, (p.settings.path.width * z) / 2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (p.activeTool === 'stamp') {
      const allowed = matchesTerrainLock(cwPt.x, cwPt.y, p.settings.stamp.terrainLock);
      const allAssets = [...BUILTIN_STAMPS, ...p.customAssets];
      const asset = allAssets.find((a) => a.id === p.settings.stamp.assetId);
      const img = asset ? assetManager.getImage(asset.src) : null;
      if (asset && img) {
        const w = img.naturalWidth * p.settings.stamp.scale * z;
        const h = img.naturalHeight * p.settings.stamp.scale * z;
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.rotate((p.settings.stamp.rotation * Math.PI) / 180);
        if (p.settings.stamp.flipX) ctx.scale(-1, 1);
        ctx.globalAlpha = allowed ? p.settings.stamp.opacity * 0.65 : 0.22;
        ctx.drawImage(img, -w / 2, -h * asset.anchorY, w, h);
        ctx.restore();
      }
    }
  }, [matchesTerrainLock]);

  const scheduleHudDraw = useCallback(() => {
    if (hudRafRef.current === null) {
      hudRafRef.current = requestAnimationFrame(drawHudNow);
    }
  }, [drawHudNow]);

  // Sync external zoom/pan (from buttons or Fit)
  useEffect(() => {
    viewRef.current = { zoom, pan };
    if (stageRef.current) {
      stageRef.current.style.transform = `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`;
    }
    scheduleHudDraw();
  }, [zoom, pan, scheduleHudDraw]);

  const applyViewImmediate = useCallback(
    (nextZoom: number, nextPan: Point) => {
      viewRef.current = { zoom: nextZoom, pan: nextPan };
      if (stageRef.current) {
        stageRef.current.style.transform = `translate3d(${nextPan.x}px, ${nextPan.y}px, 0) scale(${nextZoom})`;
      }
      scheduleHudDraw();
      if (viewSyncTimerRef.current !== null) window.clearTimeout(viewSyncTimerRef.current);
      viewSyncTimerRef.current = window.setTimeout(() => {
        propsRef.current.onChangeView(viewRef.current.zoom, viewRef.current.pan);
      }, 110);
    },
    [scheduleHudDraw]
  );

  // CRITICAL: Native NON-PASSIVE wheel & Safari gesture listeners so ONLY the map zooms (up to 800%) and browser page NEVER zooms!
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const { zoom: z, pan: vp } = viewRef.current;

      // Smooth exponential zoom works cleanly for both mouse wheel AND Mac trackpad pinch (e.ctrlKey)
      const delta = e.ctrlKey ? -e.deltaY * 0.012 : -e.deltaY * 0.0018;
      const factor = Math.exp(Math.max(-0.35, Math.min(0.35, delta)));
      const nextZoom = Math.max(0.12, Math.min(8.0, z * factor));
      const ratio = nextZoom / z;

      applyViewImmediate(nextZoom, {
        x: sx - (sx - vp.x) * ratio,
        y: sy - (sy - vp.y) * ratio,
      });
    };

    // Prevent browser page pinch-zoom anywhere on the studio window (Mac Chrome/Safari/Firefox!)
    const blockGlobalPinch = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    };
    const blockSafariGesture = (e: Event) => {
      e.preventDefault();
    };

    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    window.addEventListener('wheel', blockGlobalPinch, { passive: false });
    document.addEventListener('gesturestart', blockSafariGesture, { passive: false } as AddEventListenerOptions);
    document.addEventListener('gesturechange', blockSafariGesture, { passive: false } as AddEventListenerOptions);
    document.addEventListener('gestureend', blockSafariGesture, { passive: false } as AddEventListenerOptions);

    return () => {
      el.removeEventListener('wheel', handleNativeWheel);
      window.removeEventListener('wheel', blockGlobalPinch);
      document.removeEventListener('gesturestart', blockSafariGesture);
      document.removeEventListener('gesturechange', blockSafariGesture);
      document.removeEventListener('gestureend', blockSafariGesture);
    };
  }, [applyViewImmediate]);

  // Rebuild Terrain Cache + fast O(1) land mask buffer ONLY when terrainVersion changes
  useEffect(() => {
    renderTerrainCache(
      terrainCacheRef.current,
      meta,
      coastline,
      effects,
      layers,
      maskCanvas,
      landPaintCanvas,
      oceanPaintCanvas,
      coastlineCache
    );
    // Refresh O(1) land/sea lookup cache
    const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
    if (mCtx && maskCanvas.width > 0 && maskCanvas.height > 0) {
      const imgData = mCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
      maskAlphaRef.current = {
        w: maskCanvas.width,
        h: maskCanvas.height,
        data: imgData.data,
      };
    }
    scheduleSceneDraw();
  }, [
    meta,
    coastline,
    effects.rhumbLines,
    effects.rhumbOpacity,
    layers.ocean,
    layers.landmass,
    layers.coastline,
    maskCanvas,
    landPaintCanvas,
    oceanPaintCanvas,
    coastlineCache,
    terrainVersion,
    scheduleSceneDraw,
  ]);

  // Rebuild Static Overlay Cache ONLY when grid/vignette/frame changes
  useEffect(() => {
    renderStaticOverlayCache(overlayCacheRef.current, meta, effects, layers);
    scheduleSceneDraw();
  }, [
    meta.width,
    meta.height,
    effects.gridType,
    effects.gridSize,
    effects.gridOpacity,
    effects.gridColor,
    effects.vignetteStrength,
    effects.frameStyle,
    effects.frameColor,
    effects.frameThickness,
    layers.grid,
    layers.frame,
    scheduleSceneDraw,
  ]);

  // Redraw scene when vector objects change
  useEffect(() => {
    scheduleSceneDraw();
  }, [
    stamps,
    paths,
    texts,
    customAssets,
    layers.rivers,
    layers.paths,
    layers.stamps,
    layers.labels,
    sceneVersion,
    scheduleSceneDraw,
  ]);

  // Update floating selection toolbar position
  useEffect(() => {
    if (activeTool !== 'select' || selection.length === 0) {
      setFloatingBarPos(null);
      scheduleHudDraw();
      return;
    }
    const allAssets = [...BUILTIN_STAMPS, ...customAssets];
    const b = computeSelectionBounds(selection, stamps, texts, paths, allAssets);
    if (!b || !containerRef.current) {
      setFloatingBarPos(null);
      return;
    }
    const { zoom: z, pan: vp } = viewRef.current;
    const sx = vp.x + b.cx * z;
    const sy = vp.y + b.minY * z - 44;
    const cw = containerRef.current.clientWidth;
    setFloatingBarPos({
      x: Math.max(130, Math.min(cw - 130, sx)),
      y: Math.max(12, sy),
    });
    scheduleHudDraw();
  }, [activeTool, selection, stamps, texts, paths, customAssets, zoom, pan, scheduleHudDraw]);

  // Observe container resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        onViewportResize?.(entry.contentRect.width, entry.contentRect.height);
        scheduleHudDraw();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [onViewportResize, scheduleHudDraw]);

  // Spacebar pan
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        setSpaceDown(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const screenToWorld = (clientX: number, clientY: number): Point => {
    const rect = containerRef.current!.getBoundingClientRect();
    const { zoom: z, pan: vp } = viewRef.current;
    return {
      x: (clientX - rect.left - vp.x) / z,
      y: (clientY - rect.top - vp.y) / z,
    };
  };

  const hitTestObjects = (pt: Point): SelectionItem | null => {
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      const estW = Math.max(70, t.text.length * (t.fontSize * 0.62 + t.letterSpacing));
      const estH = t.fontSize * 1.5;
      if (Math.abs(pt.x - t.x) <= estW / 2 + 10 && Math.abs(pt.y - t.y) <= estH / 2 + 8) {
        return { id: t.id, kind: 'text' };
      }
    }

    const allAssets = [...BUILTIN_STAMPS, ...customAssets];
    const sorted = [...stamps].sort((a, b) => b.y - a.y);
    for (const st of sorted) {
      const dim = getStampDimensions(st, allAssets);
      const left = st.x - dim.width / 2;
      const top = st.y - dim.height * dim.anchorY;
      if (pt.x >= left && pt.x <= left + dim.width && pt.y >= top && pt.y <= top + dim.height) {
        return { id: st.id, kind: 'stamp' };
      }
    }

    for (let i = paths.length - 1; i >= 0; i--) {
      const p = paths[i];
      for (const node of p.points) {
        if (Math.hypot(pt.x - node.x, pt.y - node.y) <= Math.max(14, p.width + 8)) {
          return { id: p.id, kind: 'path' };
        }
      }
    }
    return null;
  };

  const hitTestHandles = (clientX: number, clientY: number): 'rotate' | 'scale' | 'box' | null => {
    if (selection.length === 0 || !containerRef.current) return null;
    const allAssets = [...BUILTIN_STAMPS, ...customAssets];
    const b = computeSelectionBounds(selection, stamps, texts, paths, allAssets);
    if (!b) return null;

    const rect = containerRef.current.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const { zoom: z, pan: vp } = viewRef.current;

    const tlx = vp.x + b.minX * z - 4;
    const tly = vp.y + b.minY * z - 4;
    const brx = vp.x + b.maxX * z + 4;
    const bry = vp.y + b.maxY * z + 4;

    const rotX = (tlx + brx) / 2;
    const rotY = tly - 24;
    if (Math.hypot(sx - rotX, sy - rotY) <= 11) return 'rotate';

    const corners = [
      [tlx, tly],
      [brx, tly],
      [tlx, bry],
      [brx, bry],
    ];
    for (const [cx, cy] of corners) {
      if (Math.hypot(sx - cx, sy - cy) <= 10) return 'scale';
    }

    if (selection.length > 1 && sx >= tlx && sx <= brx && sy >= tly && sy <= bry) {
      return 'box';
    }
    return null;
  };

  const pickStampAssetId = (): string => {
    if (!settings.stamp.randomCategoryCycle) return settings.stamp.assetId;
    const allAssets = [...BUILTIN_STAMPS, ...customAssets];
    const curr = allAssets.find((a) => a.id === settings.stamp.assetId);
    if (!curr) return settings.stamp.assetId;
    const peers = allAssets.filter((a) => a.category === curr.category);
    if (peers.length <= 1) return settings.stamp.assetId;
    return peers[Math.floor(Math.random() * peers.length)].id;
  };

  const makeStampInstance = (pt: Point, jitter = false): StampInstance => {
    const assetId = pickStampAssetId();
    const jScale = jitter
      ? 1 + (Math.random() * 2 - 1) * settings.stamp.scatterJitter
      : 1;
    const allAssets = [...BUILTIN_STAMPS, ...customAssets];
    const asset = allAssets.find((a) => a.id === assetId);
    return {
      id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      assetId,
      x: pt.x,
      y: pt.y,
      scale: Math.max(0.08, settings.stamp.scale * jScale),
      rotation: settings.stamp.rotation,
      flipX:
        jitter && settings.stamp.scatterJitter > 0.05
          ? Math.random() > 0.5
          : settings.stamp.flipX,
      opacity: settings.stamp.opacity,
      blendMode: settings.stamp.blendMode,
      customSrc: asset?.category === 'custom' ? asset.src : undefined,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const worldPt = screenToWorld(e.clientX, e.clientY);

    if (e.button === 1 || spaceDown || activeTool === 'pan') {
      dragRef.current = {
        ...dragRef.current,
        type: 'pan',
        startScreen: { x: e.clientX, y: e.clientY },
        startPan: { ...viewRef.current.pan },
      };
      return;
    }

    if (e.button !== 0) return;

    if (activeTool === 'mask') {
      const effectiveMode: 'add' | 'subtract' = e.altKey
        ? settings.mask.mode === 'add'
          ? 'subtract'
          : 'add'
        : settings.mask.mode;
      const mCtx = maskCanvas.getContext('2d')!;
      applyMaskDab(
        mCtx,
        worldPt.x,
        worldPt.y,
        settings.mask.size,
        settings.mask.roughness,
        settings.mask.shape,
        effectiveMode
      );
      const pad = settings.mask.size * 0.95 + 16;
      updateTerrainDirtyRect(
        terrainCacheRef.current,
        worldPt.x - pad,
        worldPt.y - pad,
        pad * 2,
        pad * 2,
        meta,
        layers,
        maskCanvas,
        landPaintCanvas,
        oceanPaintCanvas
      );
      dragRef.current = {
        ...dragRef.current,
        type: 'mask',
        lastWorld: worldPt,
        maskMode: effectiveMode,
      };
      scheduleSceneDraw();
    } else if (activeTool === 'brush') {
      const targetCanvas =
        settings.brush.target === 'land' ? landPaintCanvas : oceanPaintCanvas;
      paintFeatheredTextureDab(
        targetCanvas.getContext('2d')!,
        worldPt.x,
        worldPt.y,
        settings.brush.size / 2,
        settings.brush.softness,
        settings.brush.opacity * 0.45,
        settings.brush.textureId
      );
      const pad = settings.brush.size * 0.6 + 8;
      updateTerrainDirtyRect(
        terrainCacheRef.current,
        worldPt.x - pad,
        worldPt.y - pad,
        pad * 2,
        pad * 2,
        meta,
        layers,
        maskCanvas,
        landPaintCanvas,
        oceanPaintCanvas
      );
      dragRef.current = {
        ...dragRef.current,
        type: 'brush',
        lastWorld: worldPt,
      };
      scheduleSceneDraw();
    } else if (activeTool === 'stamp') {
      if (settings.stamp.scatter) {
        if (matchesTerrainLock(worldPt.x, worldPt.y, settings.stamp.terrainLock)) {
          onAddStamps([makeStampInstance(worldPt, true)], false);
        }
        dragRef.current = {
          ...dragRef.current,
          type: 'scatter',
          lastScatter: worldPt,
        };
      } else {
        if (matchesTerrainLock(worldPt.x, worldPt.y, settings.stamp.terrainLock)) {
          onAddStamps([makeStampInstance(worldPt, false)], true);
        }
      }
    } else if (activeTool === 'path') {
      // Respect Sadece Kara / Sadece Deniz lock!
      if (!matchesTerrainLock(worldPt.x, worldPt.y, settings.path.terrainLock)) {
        return;
      }
      draftPathRef.current = [worldPt];
      dragRef.current = {
        ...dragRef.current,
        type: 'path',
        lastWorld: worldPt,
      };
      scheduleSceneDraw();
    } else if (activeTool === 'text') {
      const content = settings.text.text.trim() || t.defaultLabel;
      onAddText({
        id: `txt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        text: content,
        x: worldPt.x,
        y: worldPt.y,
        fontFamily: settings.text.fontFamily,
        fontSize: settings.text.fontSize,
        color: settings.text.color,
        strokeColor: settings.text.strokeColor,
        strokeWidth: settings.text.strokeWidth,
        letterSpacing: settings.text.letterSpacing,
        arc: settings.text.arc,
        rotation: 0,
        preset: settings.text.preset,
        bold: settings.text.bold,
        italic: settings.text.italic,
        opacity: 0.96,
      });
    } else if (activeTool === 'select') {
      const allAssets = [...BUILTIN_STAMPS, ...customAssets];
      const handleHit = hitTestHandles(e.clientX, e.clientY);
      const currentBounds = computeSelectionBounds(
        selection,
        stamps,
        texts,
        paths,
        allAssets
      );

      if (handleHit === 'rotate' && currentBounds) {
        const pivot = { x: currentBounds.cx, y: currentBounds.cy };
        const startAngle = Math.atan2(worldPt.y - pivot.y, worldPt.x - pivot.x);
        liveTransformRef.current = {
          ids: new Set(selection.map((s) => s.id)),
          dx: 0,
          dy: 0,
          scaleFactor: 1,
          rotateDelta: 0,
          pivot,
        };
        dragRef.current = {
          ...dragRef.current,
          type: 'rotate',
          startWorld: worldPt,
          startBounds: currentBounds,
          startAngle,
        };
        setFloatingBarPos(null);
        return;
      }

      if (handleHit === 'scale' && currentBounds) {
        const pivot = { x: currentBounds.cx, y: currentBounds.cy };
        const startDist = Math.max(12, Math.hypot(worldPt.x - pivot.x, worldPt.y - pivot.y));
        liveTransformRef.current = {
          ids: new Set(selection.map((s) => s.id)),
          dx: 0,
          dy: 0,
          scaleFactor: 1,
          rotateDelta: 0,
          pivot,
        };
        dragRef.current = {
          ...dragRef.current,
          type: 'scale',
          startWorld: worldPt,
          startBounds: currentBounds,
          startDist,
        };
        setFloatingBarPos(null);
        return;
      }

      const hit = hitTestObjects(worldPt);
      if (hit) {
        const alreadySelected = selection.some((s) => s.id === hit.id);
        let nextSel: SelectionItem[];
        if (e.shiftKey) {
          nextSel = alreadySelected
            ? selection.filter((s) => s.id !== hit.id)
            : [...selection, hit];
          onChangeSelection(nextSel);
          return;
        } else {
          nextSel = alreadySelected ? selection : [hit];
          if (!alreadySelected) onChangeSelection(nextSel);
        }

        const moveBounds = computeSelectionBounds(nextSel, stamps, texts, paths, allAssets);
        liveTransformRef.current = {
          ids: new Set(nextSel.map((s) => s.id)),
          dx: 0,
          dy: 0,
          scaleFactor: 1,
          rotateDelta: 0,
          pivot: moveBounds ? { x: moveBounds.cx, y: moveBounds.cy } : worldPt,
        };
        dragRef.current = {
          ...dragRef.current,
          type: 'move',
          startWorld: worldPt,
          lastWorld: worldPt,
        };
        setFloatingBarPos(null);
      } else if (handleHit === 'box' && currentBounds) {
        liveTransformRef.current = {
          ids: new Set(selection.map((s) => s.id)),
          dx: 0,
          dy: 0,
          scaleFactor: 1,
          rotateDelta: 0,
          pivot: { x: currentBounds.cx, y: currentBounds.cy },
        };
        dragRef.current = {
          ...dragRef.current,
          type: 'move',
          startWorld: worldPt,
          lastWorld: worldPt,
        };
        setFloatingBarPos(null);
      } else {
        if (!e.shiftKey) onChangeSelection([]);
        marqueeRef.current = { start: worldPt, end: worldPt, additive: e.shiftKey };
        dragRef.current = {
          ...dragRef.current,
          type: 'marquee',
          startWorld: worldPt,
        };
        scheduleHudDraw();
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const worldPt = screenToWorld(e.clientX, e.clientY);
    cursorWorldRef.current = worldPt;

    if (coordsSpanRef.current) {
      const cx = Math.max(0, Math.min(meta.width, Math.round(worldPt.x)));
      const cy = Math.max(0, Math.min(meta.height, Math.round(worldPt.y)));
      coordsSpanRef.current.textContent = `${cx}, ${cy}`;
    }

    const drag = dragRef.current;
    if (drag.type === 'none') {
      scheduleHudDraw();
      return;
    }

    if (drag.type === 'pan') {
      const dx = e.clientX - drag.startScreen.x;
      const dy = e.clientY - drag.startScreen.y;
      applyViewImmediate(viewRef.current.zoom, {
        x: drag.startPan.x + dx,
        y: drag.startPan.y + dy,
      });
    } else if (drag.type === 'mask') {
      const dist = Math.hypot(worldPt.x - drag.lastWorld.x, worldPt.y - drag.lastWorld.y);
      const step = Math.max(6, settings.mask.size * 0.24);
      if (dist >= step) {
        const mCtx = maskCanvas.getContext('2d')!;
        const count = Math.ceil(dist / step);
        const minX = Math.min(drag.lastWorld.x, worldPt.x);
        const minY = Math.min(drag.lastWorld.y, worldPt.y);
        const maxX = Math.max(drag.lastWorld.x, worldPt.x);
        const maxY = Math.max(drag.lastWorld.y, worldPt.y);

        for (let i = 1; i <= count; i++) {
          const t = i / count;
          const ix = drag.lastWorld.x + (worldPt.x - drag.lastWorld.x) * t;
          const iy = drag.lastWorld.y + (worldPt.y - drag.lastWorld.y) * t;
          applyMaskDab(
            mCtx,
            ix,
            iy,
            settings.mask.size,
            settings.mask.roughness,
            settings.mask.shape,
            drag.maskMode
          );
        }
        const pad = settings.mask.size * 0.95 + 16;
        updateTerrainDirtyRect(
          terrainCacheRef.current,
          minX - pad,
          minY - pad,
          maxX - minX + pad * 2,
          maxY - minY + pad * 2,
          meta,
          layers,
          maskCanvas,
          landPaintCanvas,
          oceanPaintCanvas
        );
        drag.lastWorld = worldPt;
        scheduleSceneDraw();
      }
      scheduleHudDraw();
    } else if (drag.type === 'brush') {
      const dist = Math.hypot(worldPt.x - drag.lastWorld.x, worldPt.y - drag.lastWorld.y);
      const step = Math.max(8, settings.brush.size * 0.2);
      if (dist >= step) {
        const targetCanvas =
          settings.brush.target === 'land' ? landPaintCanvas : oceanPaintCanvas;
        const bCtx = targetCanvas.getContext('2d')!;
        const count = Math.ceil(dist / step);
        const minX = Math.min(drag.lastWorld.x, worldPt.x);
        const minY = Math.min(drag.lastWorld.y, worldPt.y);
        const maxX = Math.max(drag.lastWorld.x, worldPt.x);
        const maxY = Math.max(drag.lastWorld.y, worldPt.y);

        for (let i = 1; i <= count; i++) {
          const t = i / count;
          const ix = drag.lastWorld.x + (worldPt.x - drag.lastWorld.x) * t;
          const iy = drag.lastWorld.y + (worldPt.y - drag.lastWorld.y) * t;
          paintFeatheredTextureDab(
            bCtx,
            ix,
            iy,
            settings.brush.size / 2,
            settings.brush.softness,
            settings.brush.opacity * 0.3,
            settings.brush.textureId
          );
        }
        const pad = settings.brush.size * 0.6 + 8;
        updateTerrainDirtyRect(
          terrainCacheRef.current,
          minX - pad,
          minY - pad,
          maxX - minX + pad * 2,
          maxY - minY + pad * 2,
          meta,
          layers,
          maskCanvas,
          landPaintCanvas,
          oceanPaintCanvas
        );
        drag.lastWorld = worldPt;
        scheduleSceneDraw();
      }
      scheduleHudDraw();
    } else if (drag.type === 'scatter') {
      const dist = Math.hypot(worldPt.x - drag.lastScatter.x, worldPt.y - drag.lastScatter.y);
      if (dist >= settings.stamp.scatterSpacing) {
        const jx = (Math.random() - 0.5) * settings.stamp.scatterSpacing * 0.35;
        const jy = (Math.random() - 0.5) * settings.stamp.scatterSpacing * 0.35;
        const px = worldPt.x + jx;
        const py = worldPt.y + jy;
        if (matchesTerrainLock(px, py, settings.stamp.terrainLock)) {
          onAddStamps([makeStampInstance({ x: px, y: py }, true)], false);
        }
        drag.lastScatter = worldPt;
      }
      scheduleHudDraw();
    } else if (drag.type === 'path' && draftPathRef.current) {
      const last = draftPathRef.current[draftPathRef.current.length - 1];
      if (!last || Math.hypot(worldPt.x - last.x, worldPt.y - last.y) >= 14) {
        if (matchesTerrainLock(worldPt.x, worldPt.y, settings.path.terrainLock)) {
          draftPathRef.current.push(worldPt);
          scheduleSceneDraw();
        }
      }
      scheduleHudDraw();
    } else if (drag.type === 'move' && liveTransformRef.current) {
      liveTransformRef.current.dx = worldPt.x - drag.startWorld.x;
      liveTransformRef.current.dy = worldPt.y - drag.startWorld.y;
      scheduleSceneDraw();
      scheduleHudDraw();
    } else if (drag.type === 'scale' && liveTransformRef.current) {
      const pivot = liveTransformRef.current.pivot;
      const dist = Math.max(8, Math.hypot(worldPt.x - pivot.x, worldPt.y - pivot.y));
      liveTransformRef.current.scaleFactor = Math.max(0.15, Math.min(5, dist / drag.startDist));
      scheduleSceneDraw();
      scheduleHudDraw();
    } else if (drag.type === 'rotate' && liveTransformRef.current) {
      const pivot = liveTransformRef.current.pivot;
      const angle = Math.atan2(worldPt.y - pivot.y, worldPt.x - pivot.x);
      let deg = ((angle - drag.startAngle) * 180) / Math.PI;
      if (e.shiftKey) deg = Math.round(deg / 15) * 15;
      liveTransformRef.current.rotateDelta = Math.round(deg);
      scheduleSceneDraw();
      scheduleHudDraw();
    } else if (drag.type === 'marquee' && marqueeRef.current) {
      marqueeRef.current.end = worldPt;
      scheduleHudDraw();
    }
  };

  const handlePointerUp = () => {
    const drag = dragRef.current;
    if (drag.type === 'mask') {
      onMaskStrokeEnd();
    } else if (drag.type === 'brush') {
      onPaintStrokeEnd();
    } else if (drag.type === 'scatter') {
      onCommitStampsHistory();
    } else if (drag.type === 'path') {
      const pts = draftPathRef.current;
      draftPathRef.current = null;
      if (pts && pts.length >= 2) {
        onAddPath({
          id: `path_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: settings.path.kind,
          points: pts,
          width: settings.path.width,
          color: settings.path.color,
          opacity: settings.path.opacity,
          dashed: settings.path.dashed,
          tapered: settings.path.tapered,
          terrainLock: settings.path.terrainLock,
        });
      }
      scheduleSceneDraw();
    } else if (
      (drag.type === 'move' || drag.type === 'scale' || drag.type === 'rotate') &&
      liveTransformRef.current
    ) {
      const lt = liveTransformRef.current;
      liveTransformRef.current = null;
      if (lt.dx !== 0 || lt.dy !== 0 || lt.scaleFactor !== 1 || lt.rotateDelta !== 0) {
        onCommitTransform(lt.ids, lt.dx, lt.dy, lt.scaleFactor, lt.rotateDelta, lt.pivot);
      } else {
        scheduleSceneDraw();
        scheduleHudDraw();
      }
    } else if (drag.type === 'marquee' && marqueeRef.current) {
      const mq = marqueeRef.current;
      marqueeRef.current = null;
      const box: BoundingBox = {
        minX: Math.min(mq.start.x, mq.end.x),
        minY: Math.min(mq.start.y, mq.end.y),
        maxX: Math.max(mq.start.x, mq.end.x),
        maxY: Math.max(mq.start.y, mq.end.y),
        cx: (mq.start.x + mq.end.x) / 2,
        cy: (mq.start.y + mq.end.y) / 2,
        width: Math.abs(mq.end.x - mq.start.x),
        height: Math.abs(mq.end.y - mq.start.y),
      };

      if (box.width > 4 || box.height > 4) {
        const allAssets = [...BUILTIN_STAMPS, ...customAssets];
        const found: SelectionItem[] = mq.additive ? [...selection] : [];
        const existingIds = new Set(found.map((f) => f.id));

        const tryAdd = (item: SelectionItem) => {
          if (existingIds.has(item.id)) return;
          const b = getObjectBounds(item, stamps, texts, paths, allAssets);
          if (b && boxesIntersect(box, b)) {
            found.push(item);
            existingIds.add(item.id);
          }
        };

        if (layers.stamps) {
          for (const st of stamps) tryAdd({ id: st.id, kind: 'stamp' });
        }
        if (layers.labels) {
          for (const tx of texts) tryAdd({ id: tx.id, kind: 'text' });
        }
        if (layers.rivers || layers.paths) {
          for (const p of paths) tryAdd({ id: p.id, kind: 'path' });
        }
        onChangeSelection(found);
      }
      scheduleHudDraw();
    }

    dragRef.current.type = 'none';
  };

  const cursorClass =
    spaceDown || activeTool === 'pan'
      ? 'cursor-grab active:cursor-grabbing'
      : activeTool === 'select'
        ? 'cursor-default'
        : activeTool === 'text'
          ? 'cursor-text'
          : 'cursor-crosshair';

  const cssFilter = getCssFilterForPreset(effects.filterPreset);

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        cursorWorldRef.current = null;
        scheduleHudDraw();
      }}
      className={`flex-1 relative overflow-hidden bg-[#131417] touch-none ${cursorClass}`}
    >
      {/* Hardware-accelerated Map Stage with GPU-composited filter & paper grain */}
      <div
        ref={stageRef}
        className="absolute top-0 left-0 origin-top-left shadow-[0_20px_60px_rgba(0,0,0,0.65)] ring-1 ring-white/10 will-change-transform"
        style={{
          width: meta.width,
          height: meta.height,
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          filter: cssFilter,
        }}
      >
        <canvas
          ref={displayCanvasRef}
          width={meta.width}
          height={meta.height}
          className="block w-full h-full"
        />
        {effects.paperGrainOpacity > 0.005 && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: 'url(assets/textures/parchment.png)',
              backgroundRepeat: 'repeat',
              opacity: effects.paperGrainOpacity,
              mixBlendMode: 'multiply',
            }}
          />
        )}
      </div>

      {/* Viewport-sized 60fps HUD Overlay */}
      <canvas
        ref={hudCanvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none z-10"
      />

      {/* Floating Quick Action Toolbar above Selection */}
      {activeTool === 'select' && selection.length > 0 && floatingBarPos && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            left: floatingBarPos.x,
            top: floatingBarPos.y,
            transform: 'translateX(-50%)',
          }}
          className="absolute z-20 flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-[#1e2024]/95 border border-[#383d47] shadow-xl backdrop-blur-sm text-xs"
        >
          <span className="px-2 text-[11px] font-medium text-[#e5a93b] tabular-nums">
            {t.selectedShort(selection.length)}
          </span>
          <span className="w-px h-4 bg-[#343842] mx-0.5" />
          <button
            onClick={() => onQuickScaleSelected(0.9)}
            title={t.shrinkTooltip}
            className="p-1.5 rounded hover:bg-[#2d3139] text-[#d5d8de] cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onQuickScaleSelected(1.1)}
            title={t.growTooltip}
            className="p-1.5 rounded hover:bg-[#2d3139] text-[#d5d8de] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onQuickFlipSelected}
            title={t.flipTooltip}
            className="p-1.5 rounded hover:bg-[#2d3139] text-[#d5d8de] cursor-pointer"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onQuickDuplicateSelected}
            title={t.duplicateTooltip}
            className="p-1.5 rounded hover:bg-[#2d3139] text-[#d5d8de] cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onQuickDeleteSelected}
            title={t.deleteTooltip}
            className="p-1.5 rounded hover:bg-[#3d2222] text-[#f0766c] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Minimal Bottom-Left Status Strip */}
      <div className="absolute bottom-3 left-3 z-10 pointer-events-none flex items-center gap-2.5 px-2.5 py-1 rounded-md bg-[#1b1d21]/90 border border-[#30343c] text-[11px] text-[#9aa0ab]">
        <span ref={coordsSpanRef} className="font-mono text-[#e8eaed] tabular-nums w-20">
          0, 0
        </span>
        <span className="text-[#3a3f4a]">•</span>
        <span className="font-mono text-[#9aa0ab]">
          {meta.width}×{meta.height}
        </span>
        <span className="hidden md:inline text-[#3a3f4a]">•</span>
        <span className="hidden md:inline text-[#7d838f]">
          {activeTool === 'select' ? t.canvasHintSelect : t.canvasHintDraw}
        </span>
      </div>
    </div>
  );
};
