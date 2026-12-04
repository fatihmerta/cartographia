import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BUILTIN_STAMPS } from './assets/catalog';
import { ExportModal } from './components/ExportModal';
import { MapCanvas } from './components/MapCanvas';
import { NewMapModal } from './components/NewMapModal';
import { ResizeMapModal } from './components/ResizeMapModal';
import { RightPanel } from './components/RightPanel';
import { SubToolbar } from './components/SubToolbar';
import { ToolDock } from './components/ToolDock';
import { TopBar } from './components/TopBar';
import { assetManager } from './engine/assetLoader';
import { type CoastlineCache, renderCoastlineLayers } from './engine/coastline';
import { renderMapScene } from './engine/renderer';
import {
  canvasToBlobAsync,
  downloadProjectFile,
  loadAutosaveProject,
  loadBlobOntoCanvas,
  loadDataUrlOntoCanvas,
  saveAutosaveRecord,
} from './engine/storage';
import { generateProceduralWorld } from './engine/worldGenerator';
import { useI18n } from './i18n/LanguageContext';
import type {
  CoastlineConfig,
  EffectsConfig,
  LayerVisibility,
  MapMeta,
  PathObject,
  Point,
  SelectionItem,
  SerializedMapProject,
  StampAsset,
  StampInstance,
  TextObject,
  ToolSettings,
  ToolType,
  WorldGenOptions,
} from './types/map';

const DEFAULT_WIDTH = 2048;
const DEFAULT_HEIGHT = 1152;

const DEFAULT_META: MapMeta = {
  title: 'Eldoria Kadim Diyarı',
  width: DEFAULT_WIDTH,
  height: DEFAULT_HEIGHT,
  mode: 'world',
  baseLandTexture: 'parchment',
  baseOceanTexture: 'ocean',
};

const DEFAULT_COASTLINE: CoastlineConfig = {
  enabled: true,
  outlineColor: '#2c1e12',
  outlineWidth: 2,
  rippleEnabled: true,
  rippleColor: '#1f3642',
  rippleCount: 3,
  rippleSpacing: 9,
  coastalGlowColor: '#8ebbc2',
  coastalGlowOpacity: 0.42,
  innerShadowColor: '#4c351e',
  innerShadowOpacity: 0.28,
};

const DEFAULT_EFFECTS: EffectsConfig = {
  filterPreset: 'classic',
  vignetteStrength: 0.42,
  paperGrainOpacity: 0.14,
  rhumbLines: true,
  rhumbOpacity: 0.14,
  frameStyle: 'ornate',
  frameColor: '#c9a050',
  frameThickness: 1,
  gridType: 'none',
  gridSize: 72,
  gridOpacity: 0.22,
  gridColor: '#261a0e',
};

const DEFAULT_LAYERS: LayerVisibility = {
  ocean: true,
  landmass: true,
  coastline: true,
  rivers: true,
  paths: true,
  stamps: true,
  labels: true,
  grid: true,
  frame: true,
};

const DEFAULT_TOOL_SETTINGS: ToolSettings = {
  mask: {
    mode: 'add',
    size: 84,
    roughness: 0.65,
    shape: 'organic',
  },
  brush: {
    target: 'land',
    textureId: 'grassland',
    size: 120,
    softness: 0.72,
    opacity: 0.65,
    textureScale: 1,
  },
  stamp: {
    assetId: 'tree_pine_1',
    scale: 0.2,
    rotation: 0,
    flipX: false,
    opacity: 1,
    blendMode: 'source-over',
    placementMode: 'area',
    areaRadius: 110,
    density: 0.55,
    scatterJitter: 0.18,
    autoVariant: true,
    terrainLock: 'land',
  },
  path: {
    kind: 'river',
    width: 7,
    color: '#4c7c8f',
    opacity: 0.92,
    dashed: false,
    tapered: true,
    terrainLock: 'land',
  },
  text: {
    text: 'VALORIA KRALLIĞI',
    preset: 'kingdom',
    fontFamily: 'Cinzel Decorative',
    fontSize: 30,
    color: '#28170a',
    strokeColor: '#efe1c1',
    strokeWidth: 4,
    letterSpacing: 4,
    arc: 10,
    bold: true,
    italic: false,
  },
};

/**
 * Copy-on-Write History Entry!
 * Raster ImageData buffers are ONLY re-captured when rasterDirty = true.
 * Vector edits (placing/moving/deleting/scaling stamps, labels, paths) share raster refs -> 0.05ms!
 */
interface HistorySnapshot {
  width: number;
  height: number;
  stamps: StampInstance[];
  paths: PathObject[];
  texts: TextObject[];
  maskData: ImageData;
  landData: ImageData;
  oceanData: ImageData;
}

function createCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function resizeCanvasContent(
  canvas: HTMLCanvasElement,
  newW: number,
  newH: number,
  mode: 'extend' | 'scale'
) {
  const copy = createCanvas(canvas.width, canvas.height);
  copy.getContext('2d')!.drawImage(canvas, 0, 0);
  canvas.width = newW;
  canvas.height = newH;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, newW, newH);
  if (mode === 'scale') {
    ctx.drawImage(copy, 0, 0, newW, newH);
  } else {
    const dx = Math.round((newW - copy.width) / 2);
    const dy = Math.round((newH - copy.height) / 2);
    ctx.drawImage(copy, dx, dy);
  }
}

export default function App() {
  const { lang, t } = useI18n();
  const [meta, setMeta] = useState<MapMeta>(DEFAULT_META);
  const [coastline, setCoastline] = useState<CoastlineConfig>(DEFAULT_COASTLINE);
  const [effects, setEffects] = useState<EffectsConfig>(DEFAULT_EFFECTS);
  const [layers, setLayers] = useState<LayerVisibility>(DEFAULT_LAYERS);
  const [stamps, setStamps] = useState<StampInstance[]>([]);
  const [paths, setPaths] = useState<PathObject[]>([]);
  const [texts, setTexts] = useState<TextObject[]>([]);
  const [customAssets, setCustomAssets] = useState<StampAsset[]>([]);

  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [settings, setSettings] = useState<ToolSettings>(DEFAULT_TOOL_SETTINGS);
  const [selection, setSelection] = useState<SelectionItem[]>([]);

  const [zoom, setZoom] = useState(0.55);
  const [pan, setPan] = useState<Point>({ x: 40, y: 24 });
  const viewportRef = useRef({ w: 1000, h: 680 });

  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [preferredTab, setPreferredTab] = useState<'assets' | 'inspector' | 'layers' | undefined>(
    undefined
  );

  const [newMapOpen, setNewMapOpen] = useState(false);
  const [resizeOpen, setResizeOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<
    'preparing' | 'saved' | 'ready' | 'loaded' | 'autosave' | 'imported'
  >('preparing');
  const [terrainVersion, setTerrainVersion] = useState(0);
  const [sceneVersion, setSceneVersion] = useState(0);

  const maskCanvasRef = useRef<HTMLCanvasElement>(createCanvas(DEFAULT_WIDTH, DEFAULT_HEIGHT));
  const landPaintRef = useRef<HTMLCanvasElement>(createCanvas(DEFAULT_WIDTH, DEFAULT_HEIGHT));
  const oceanPaintRef = useRef<HTMLCanvasElement>(createCanvas(DEFAULT_WIDTH, DEFAULT_HEIGHT));
  const [coastlineCache, setCoastlineCache] = useState<CoastlineCache | null>(null);

  // Cached async raster blobs for zero-freeze IndexedDB autosave!
  const cachedBlobsRef = useRef<{
    dirty: boolean;
    mask: Blob | null;
    land: Blob | null;
    ocean: Blob | null;
  }>({ dirty: true, mask: null, land: null, ocean: null });

  const historyRef = useRef<HistorySnapshot[]>([]);
  const historyIdxRef = useRef<number>(-1);
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });

  const stateRef = useRef({ stamps, paths, texts, meta });
  stateRef.current = { stamps, paths, texts, meta };

  const rebuildCoastline = useCallback(
    (cfg: CoastlineConfig = coastline, scaleFactor = 0.5) => {
      if (!cfg.enabled) {
        setCoastlineCache(null);
        setTerrainVersion((v) => v + 1);
        return;
      }
      const cache = renderCoastlineLayers(maskCanvasRef.current, cfg, scaleFactor);
      setCoastlineCache(cache);
      setTerrainVersion((v) => v + 1);
    },
    [coastline]
  );

  const pushHistorySnapshot = useCallback(
    (
      opts: {
        rasterDirty?: boolean;
        stamps?: StampInstance[];
        paths?: PathObject[];
        texts?: TextObject[];
      } = {}
    ) => {
      const nextStamps = opts.stamps ?? stateRef.current.stamps;
      const nextPaths = opts.paths ?? stateRef.current.paths;
      const nextTexts = opts.texts ?? stateRef.current.texts;
      const w = maskCanvasRef.current.width;
      const h = maskCanvasRef.current.height;
      const prevSnap = historyRef.current[historyIdxRef.current];

      const mustCaptureRaster =
        opts.rasterDirty || !prevSnap || prevSnap.width !== w || prevSnap.height !== h;

      let maskData: ImageData;
      let landData: ImageData;
      let oceanData: ImageData;

      if (mustCaptureRaster) {
        cachedBlobsRef.current.dirty = true;
        maskData = maskCanvasRef.current
          .getContext('2d', { willReadFrequently: true })!
          .getImageData(0, 0, w, h);
        landData = landPaintRef.current
          .getContext('2d', { willReadFrequently: true })!
          .getImageData(0, 0, w, h);
        oceanData = oceanPaintRef.current
          .getContext('2d', { willReadFrequently: true })!
          .getImageData(0, 0, w, h);
      } else {
        // Share immutable raster references (0ms!)
        maskData = prevSnap.maskData;
        landData = prevSnap.landData;
        oceanData = prevSnap.oceanData;
      }

      const snap: HistorySnapshot = {
        width: w,
        height: h,
        stamps: structuredClone(nextStamps),
        paths: structuredClone(nextPaths),
        texts: structuredClone(nextTexts),
        maskData,
        landData,
        oceanData,
      };
      const truncated = historyRef.current.slice(0, historyIdxRef.current + 1);
      truncated.push(snap);
      if (truncated.length > 30) truncated.shift();
      historyRef.current = truncated;
      historyIdxRef.current = truncated.length - 1;
      setHistoryState({
        canUndo: historyIdxRef.current > 0,
        canRedo: false,
      });
    },
    []
  );

  const restoreHistoryIndex = useCallback(
    (idx: number) => {
      const snap = historyRef.current[idx];
      if (!snap) return;
      const prevSnap = historyRef.current[historyIdxRef.current];
      historyIdxRef.current = idx;

      const rasterChanged =
        !prevSnap ||
        prevSnap.maskData !== snap.maskData ||
        prevSnap.landData !== snap.landData ||
        prevSnap.oceanData !== snap.oceanData;

      if (rasterChanged) {
        if (maskCanvasRef.current.width !== snap.width || maskCanvasRef.current.height !== snap.height) {
          maskCanvasRef.current.width = snap.width;
          maskCanvasRef.current.height = snap.height;
          landPaintRef.current.width = snap.width;
          landPaintRef.current.height = snap.height;
          oceanPaintRef.current.width = snap.width;
          oceanPaintRef.current.height = snap.height;
          setMeta((m) => ({ ...m, width: snap.width, height: snap.height }));
        }
        maskCanvasRef.current.getContext('2d')!.putImageData(snap.maskData, 0, 0);
        landPaintRef.current.getContext('2d')!.putImageData(snap.landData, 0, 0);
        oceanPaintRef.current.getContext('2d')!.putImageData(snap.oceanData, 0, 0);
        rebuildCoastline();
      }

      setStamps(structuredClone(snap.stamps));
      setPaths(structuredClone(snap.paths));
      setTexts(structuredClone(snap.texts));
      setSelection([]);
      setHistoryState({
        canUndo: idx > 0,
        canRedo: idx < historyRef.current.length - 1,
      });
    },
    [rebuildCoastline]
  );

  const handleUndo = useCallback(() => {
    if (historyIdxRef.current > 0) restoreHistoryIndex(historyIdxRef.current - 1);
  }, [restoreHistoryIndex]);

  const handleRedo = useCallback(() => {
    if (historyIdxRef.current < historyRef.current.length - 1) {
      restoreHistoryIndex(historyIdxRef.current + 1);
    }
  }, [restoreHistoryIndex]);

  const fitMapToViewport = useCallback(
    (
      vw = viewportRef.current.w,
      vh = viewportRef.current.h,
      mw = stateRef.current.meta.width,
      mh = stateRef.current.meta.height
    ) => {
      if (vw < 100 || vh < 100) return;
      const pad = 44;
      const scale = Math.min((vw - pad) / mw, (vh - pad) / mh);
      const clamped = Math.max(0.12, Math.min(1.5, scale));
      setZoom(clamped);
      setPan({
        x: Math.round((vw - mw * clamped) / 2),
        y: Math.round((vh - mh * clamped) / 2),
      });
    },
    []
  );

  const setCanvasDimensions = (w: number, h: number) => {
    maskCanvasRef.current.width = w;
    maskCanvasRef.current.height = h;
    landPaintRef.current.width = w;
    landPaintRef.current.height = h;
    oceanPaintRef.current.width = w;
    oceanPaintRef.current.height = h;
  };

  const runWorldGeneration = useCallback(
    (options: WorldGenOptions) => {
      setCanvasDimensions(options.width, options.height);
      const isParchment = options.style === 'parchment';
      const nextMeta: MapMeta = {
        ...stateRef.current.meta,
        width: options.width,
        height: options.height,
        baseLandTexture: 'parchment',
        baseOceanTexture: isParchment ? 'parchment_ocean' : 'ocean',
      };
      const nextCoast: CoastlineConfig = {
        ...coastline,
        outlineColor: '#2c1e12',
        rippleColor: isParchment ? '#543f28' : '#1f3642',
        coastalGlowColor: isParchment ? '#d7c29c' : '#8ebbc2',
        coastalGlowOpacity: isParchment ? 0.25 : 0.42,
      };
      const nextEffects: EffectsConfig = {
        ...effects,
        filterPreset: isParchment ? 'parchment' : 'classic',
        paperGrainOpacity: isParchment ? 0.22 : 0.14,
      };

      const generated = generateProceduralWorld(
        maskCanvasRef.current,
        landPaintRef.current,
        oceanPaintRef.current,
        options,
        lang
      );

      setMeta(nextMeta);
      setCoastline(nextCoast);
      setEffects(nextEffects);
      setStamps(generated.stamps);
      setPaths(generated.paths);
      setTexts(generated.texts);
      setSelection([]);

      const cache = renderCoastlineLayers(maskCanvasRef.current, nextCoast, 0.5);
      setCoastlineCache(cache);
      setTerrainVersion((v) => v + 1);
      pushHistorySnapshot({
        rasterDirty: true,
        stamps: generated.stamps,
        paths: generated.paths,
        texts: generated.texts,
      });
      setTimeout(
        () =>
          fitMapToViewport(
            viewportRef.current.w,
            viewportRef.current.h,
            options.width,
            options.height
          ),
        30
      );
    },
    [coastline, effects, pushHistorySnapshot, fitMapToViewport, lang]
  );

  const handleCreateBlank = useCallback(
    (style: 'fantasy' | 'parchment', startWithLand: boolean, width: number, height: number) => {
      setCanvasDimensions(width, height);
      const mCtx = maskCanvasRef.current.getContext('2d')!;
      mCtx.clearRect(0, 0, width, height);
      if (startWithLand) {
        mCtx.fillStyle = '#ffffff';
        mCtx.fillRect(0, 0, width, height);
      }
      landPaintRef.current.getContext('2d')!.clearRect(0, 0, width, height);
      oceanPaintRef.current.getContext('2d')!.clearRect(0, 0, width, height);

      const isParchment = style === 'parchment';
      const nextCoast: CoastlineConfig = {
        ...coastline,
        rippleColor: isParchment ? '#543f28' : '#1f3642',
        coastalGlowColor: isParchment ? '#d7c29c' : '#8ebbc2',
      };
      setMeta((m) => ({
        ...m,
        width,
        height,
        baseLandTexture: 'parchment',
        baseOceanTexture: isParchment ? 'parchment_ocean' : 'ocean',
      }));
      setCoastline(nextCoast);
      setEffects((e) => ({
        ...e,
        filterPreset: isParchment ? 'parchment' : 'classic',
      }));
      setStamps([]);
      setPaths([]);
      setTexts([]);
      setSelection([]);

      const cache = renderCoastlineLayers(maskCanvasRef.current, nextCoast, 0.5);
      setCoastlineCache(cache);
      setTerrainVersion((v) => v + 1);
      pushHistorySnapshot({ rasterDirty: true, stamps: [], paths: [], texts: [] });
      setTimeout(
        () => fitMapToViewport(viewportRef.current.w, viewportRef.current.h, width, height),
        30
      );
    },
    [coastline, pushHistorySnapshot, fitMapToViewport]
  );

  const handleResizeMap = useCallback(
    (newW: number, newH: number, mode: 'extend' | 'scale') => {
      const oldW = meta.width;
      const oldH = meta.height;
      if (newW === oldW && newH === oldH) return;

      resizeCanvasContent(maskCanvasRef.current, newW, newH, mode);
      resizeCanvasContent(landPaintRef.current, newW, newH, mode);
      resizeCanvasContent(oceanPaintRef.current, newW, newH, mode);

      const dx = Math.round((newW - oldW) / 2);
      const dy = Math.round((newH - oldH) / 2);
      const sx = newW / oldW;
      const sy = newH / oldH;
      const avgS = (sx + sy) / 2;

      const nextStamps = stamps.map((s) =>
        mode === 'scale'
          ? { ...s, x: s.x * sx, y: s.y * sy, scale: s.scale * avgS }
          : { ...s, x: s.x + dx, y: s.y + dy }
      );
      const nextTexts = texts.map((t) =>
        mode === 'scale'
          ? { ...t, x: t.x * sx, y: t.y * sy, fontSize: Math.max(10, Math.round(t.fontSize * avgS)) }
          : { ...t, x: t.x + dx, y: t.y + dy }
      );
      const nextPaths = paths.map((p) => ({
        ...p,
        points: p.points.map((pt) =>
          mode === 'scale' ? { x: pt.x * sx, y: pt.y * sy } : { x: pt.x + dx, y: pt.y + dy }
        ),
      }));

      setMeta((m) => ({ ...m, width: newW, height: newH }));
      setStamps(nextStamps);
      setTexts(nextTexts);
      setPaths(nextPaths);
      setSelection([]);

      const cache = renderCoastlineLayers(maskCanvasRef.current, coastline, 0.5);
      setCoastlineCache(cache);
      setTerrainVersion((v) => v + 1);
      pushHistorySnapshot({
        rasterDirty: true,
        stamps: nextStamps,
        paths: nextPaths,
        texts: nextTexts,
      });
      setTimeout(
        () => fitMapToViewport(viewportRef.current.w, viewportRef.current.h, newW, newH),
        30
      );
    },
    [meta.width, meta.height, stamps, texts, paths, coastline, pushHistorySnapshot, fitMapToViewport]
  );

  // Initial startup
  const initializedRef = useRef(false);
  useEffect(() => {
    const unsub = assetManager.onLoad(() => {
      setTerrainVersion((v) => v + 1);
      setSceneVersion((v) => v + 1);
    });

    if (!initializedRef.current) {
      initializedRef.current = true;
      (async () => {
        await assetManager.preloadCoreAssets();
        const saved = await loadAutosaveProject();
        if (saved && (saved.version === 1 || saved.version === 2)) {
          setCanvasDimensions(saved.meta.width, saved.meta.height);
          setMeta(saved.meta);
          setCoastline(saved.coastline);
          setEffects({
            ...DEFAULT_EFFECTS,
            ...saved.effects,
          });
          setLayers(saved.layers);
          setStamps(saved.stamps);
          setPaths(saved.paths);
          setTexts(saved.texts);
          setCustomAssets(saved.customAssets || []);
          if (saved.version === 2) {
            cachedBlobsRef.current = {
              dirty: false,
              mask: saved.maskBlob,
              land: saved.landPaintBlob,
              ocean: saved.oceanPaintBlob,
            };
            await Promise.all([
              loadBlobOntoCanvas(saved.maskBlob, maskCanvasRef.current),
              loadBlobOntoCanvas(saved.landPaintBlob, landPaintRef.current),
              loadBlobOntoCanvas(saved.oceanPaintBlob, oceanPaintRef.current),
            ]);
          } else {
            await Promise.all([
              loadDataUrlOntoCanvas(saved.maskDataUrl, maskCanvasRef.current),
              loadDataUrlOntoCanvas(saved.landPaintDataUrl, landPaintRef.current),
              loadDataUrlOntoCanvas(saved.oceanPaintDataUrl, oceanPaintRef.current),
            ]);
          }
          const cache = renderCoastlineLayers(maskCanvasRef.current, saved.coastline, 0.5);
          setCoastlineCache(cache);
          setTerrainVersion((v) => v + 1);
          pushHistorySnapshot({
            rasterDirty: true,
            stamps: saved.stamps,
            paths: saved.paths,
            texts: saved.texts,
          });
          setAutosaveStatus('loaded');
          setTimeout(
            () =>
              fitMapToViewport(
                viewportRef.current.w,
                viewportRef.current.h,
                saved.meta.width,
                saved.meta.height
              ),
            80
          );
        } else {
          runWorldGeneration({
            preset: 'continents',
            seed: 42817,
            seaLevel: 0.49,
            roughness: 0.68,
            autoBiomes: true,
            autoStamps: true,
            style: 'fantasy',
            width: DEFAULT_WIDTH,
            height: DEFAULT_HEIGHT,
          });
          setAutosaveStatus('autosave');
        }
      })();
    }

    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!initializedRef.current) return;
    rebuildCoastline(coastline, 0.5);
  }, [coastline, rebuildCoastline]);

  // Debounced IndexedDB autosave (runs lazily 3s after edits so never stutters!)
  const buildSerializedProject = useCallback((): SerializedMapProject => {
    return {
      version: 1,
      savedAt: new Date().toISOString(),
      meta,
      coastline,
      effects,
      layers,
      stamps,
      paths,
      texts,
      customAssets,
      maskDataUrl: maskCanvasRef.current.toDataURL('image/png'),
      landPaintDataUrl: landPaintRef.current.toDataURL('image/png'),
      oceanPaintDataUrl: oceanPaintRef.current.toDataURL('image/png'),
    };
  }, [meta, coastline, effects, layers, stamps, paths, texts, customAssets]);

  // Non-blocking async Blob IndexedDB autosave (ZERO main-thread toDataURL freeze!)
  useEffect(() => {
    if (historyIdxRef.current < 0) return;
    const timer = setTimeout(async () => {
      try {
        if (cachedBlobsRef.current.dirty) {
          const [mask, land, ocean] = await Promise.all([
            canvasToBlobAsync(maskCanvasRef.current),
            canvasToBlobAsync(landPaintRef.current),
            canvasToBlobAsync(oceanPaintRef.current),
          ]);
          cachedBlobsRef.current = { dirty: false, mask, land, ocean };
        }
        await saveAutosaveRecord({
          version: 2,
          savedAt: new Date().toISOString(),
          meta,
          coastline,
          effects,
          layers,
          stamps,
          paths,
          texts,
          customAssets,
          maskBlob: cachedBlobsRef.current.mask,
          landPaintBlob: cachedBlobsRef.current.land,
          oceanPaintBlob: cachedBlobsRef.current.ocean,
        });
        setAutosaveStatus('saved');
      } catch {
        setAutosaveStatus('ready');
      }
    }, 4000);
    const autosaveLabel =
    autosaveStatus === 'saved'
      ? t.statusSaved
      : autosaveStatus === 'loaded'
        ? t.statusLoadedProject
        : autosaveStatus === 'autosave'
          ? t.statusAutoSave
          : autosaveStatus === 'imported'
            ? t.statusProjectLoaded
            : autosaveStatus === 'ready'
              ? t.statusReady
              : t.statusPreparing;

  return () => clearTimeout(timer);
  }, [meta, coastline, effects, layers, stamps, paths, texts, customAssets, terrainVersion]);

  // Selection Bulk Operations
  const handleSelectAll = useCallback(() => {
    setActiveTool('select');
    const all: SelectionItem[] = [
      ...stamps.map((s) => ({ id: s.id, kind: 'stamp' as const })),
      ...texts.map((t) => ({ id: t.id, kind: 'text' as const })),
      ...paths.map((p) => ({ id: p.id, kind: 'path' as const })),
    ];
    setSelection(all);
  }, [stamps, texts, paths]);

  const handleSelectSameType = useCallback(() => {
    const selIds = new Set(selection.map((s) => s.id));
    const assetTypes = new Set(
      stamps.filter((s) => selIds.has(s.id)).map((s) => s.assetId)
    );
    if (assetTypes.size === 0) return;
    const matching: SelectionItem[] = stamps
      .filter((s) => assetTypes.has(s.assetId))
      .map((s) => ({ id: s.id, kind: 'stamp' as const }));
    setSelection(matching);
  }, [selection, stamps]);

  const handleBulkDelete = useCallback(() => {
    if (selection.length === 0) return;
    const delIds = new Set(selection.map((s) => s.id));
    const nextStamps = stamps.filter((s) => !delIds.has(s.id));
    const nextTexts = texts.filter((t) => !delIds.has(t.id));
    const nextPaths = paths.filter((p) => !delIds.has(p.id));
    setStamps(nextStamps);
    setTexts(nextTexts);
    setPaths(nextPaths);
    setSelection([]);
    pushHistorySnapshot({
      rasterDirty: false,
      stamps: nextStamps,
      paths: nextPaths,
      texts: nextTexts,
    });
  }, [selection, stamps, texts, paths, pushHistorySnapshot]);

  const handleBulkDuplicate = useCallback(() => {
    if (selection.length === 0) return;
    const selIds = new Set(selection.map((s) => s.id));
    const newSel: SelectionItem[] = [];
    const addedStamps: StampInstance[] = [];
    const addedTexts: TextObject[] = [];
    const addedPaths: PathObject[] = [];

    for (const s of stamps) {
      if (!selIds.has(s.id)) continue;
      const id = `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      addedStamps.push({ ...s, id, x: s.x + 28, y: s.y + 22 });
      newSel.push({ id, kind: 'stamp' });
    }
    for (const t of texts) {
      if (!selIds.has(t.id)) continue;
      const id = `txt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      addedTexts.push({ ...t, id, x: t.x + 28, y: t.y + 22 });
      newSel.push({ id, kind: 'text' });
    }
    for (const p of paths) {
      if (!selIds.has(p.id)) continue;
      const id = `path_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      addedPaths.push({
        ...p,
        id,
        points: p.points.map((pt) => ({ x: pt.x + 28, y: pt.y + 22 })),
      });
      newSel.push({ id, kind: 'path' });
    }

    const nextStamps = [...stamps, ...addedStamps];
    const nextTexts = [...texts, ...addedTexts];
    const nextPaths = [...paths, ...addedPaths];
    setStamps(nextStamps);
    setTexts(nextTexts);
    setPaths(nextPaths);
    setSelection(newSel);
    pushHistorySnapshot({
      rasterDirty: false,
      stamps: nextStamps,
      paths: nextPaths,
      texts: nextTexts,
    });
  }, [selection, stamps, texts, paths, pushHistorySnapshot]);

  const handleBulkFlip = useCallback(() => {
    if (selection.length === 0) return;
    const selIds = new Set(selection.map((s) => s.id));
    const nextStamps = stamps.map((s) =>
      selIds.has(s.id) ? { ...s, flipX: !s.flipX } : s
    );
    setStamps(nextStamps);
    pushHistorySnapshot({ rasterDirty: false, stamps: nextStamps });
  }, [selection, stamps, pushHistorySnapshot]);

  const handleBulkScale = useCallback(
    (factor: number) => {
      if (selection.length === 0) return;
      const selIds = new Set(selection.map((s) => s.id));
      const nextStamps = stamps.map((s) =>
        selIds.has(s.id)
          ? { ...s, scale: Math.max(0.06, Math.min(2.2, +(s.scale * factor).toFixed(3))) }
          : s
      );
      const nextTexts = texts.map((t) =>
        selIds.has(t.id)
          ? { ...t, fontSize: Math.max(8, Math.min(96, Math.round(t.fontSize * factor))) }
          : t
      );
      setStamps(nextStamps);
      setTexts(nextTexts);
      pushHistorySnapshot({ rasterDirty: false, stamps: nextStamps, texts: nextTexts });
    },
    [selection, stamps, texts, pushHistorySnapshot]
  );

  const handleCommitTransform = useCallback(
    (
      ids: Set<string>,
      dx: number,
      dy: number,
      scaleFactor: number,
      rotateDelta: number,
      pivot: Point
    ) => {
      const transformPt = (pt: Point): Point => {
        let x = pt.x - pivot.x;
        let y = pt.y - pivot.y;
        if (scaleFactor !== 1) {
          x *= scaleFactor;
          y *= scaleFactor;
        }
        if (rotateDelta !== 0) {
          const rad = (rotateDelta * Math.PI) / 180;
          const c = Math.cos(rad);
          const s = Math.sin(rad);
          const rx = x * c - y * s;
          const ry = x * s + y * c;
          x = rx;
          y = ry;
        }
        return { x: x + pivot.x + dx, y: y + pivot.y + dy };
      };

      const nextStamps = stamps.map((s) => {
        if (!ids.has(s.id)) return s;
        const np = transformPt({ x: s.x, y: s.y });
        return {
          ...s,
          x: np.x,
          y: np.y,
          scale: Math.max(0.06, Math.min(2.5, +(s.scale * scaleFactor).toFixed(3))),
          rotation: Math.round(s.rotation + rotateDelta),
        };
      });
      const nextTexts = texts.map((t) => {
        if (!ids.has(t.id)) return t;
        const np = transformPt({ x: t.x, y: t.y });
        return {
          ...t,
          x: np.x,
          y: np.y,
          fontSize: Math.max(8, Math.min(110, Math.round(t.fontSize * scaleFactor))),
          rotation: Math.round(t.rotation + rotateDelta),
        };
      });
      const nextPaths = paths.map((p) => {
        if (!ids.has(p.id)) return p;
        return {
          ...p,
          points: p.points.map(transformPt),
        };
      });

      setStamps(nextStamps);
      setTexts(nextTexts);
      setPaths(nextPaths);
      pushHistorySnapshot({
        rasterDirty: false,
        stamps: nextStamps,
        paths: nextPaths,
        texts: nextTexts,
      });
    },
    [stamps, texts, paths, pushHistorySnapshot]
  );

  // Global keyboard shortcuts (Undo/Redo, Select All, Duplicate, Delete, Nudge, Tools)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();

      if (mod && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && k === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && k === 'a') {
        e.preventDefault();
        handleSelectAll();
        return;
      }
      if (mod && k === 'd') {
        e.preventDefault();
        handleBulkDuplicate();
        return;
      }

      if (e.key === 'Escape') {
        setSelection([]);
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selection.length > 0) {
        e.preventDefault();
        handleBulkDelete();
        return;
      }

      // Arrow keys nudge selected objects!
      if (
        selection.length > 0 &&
        (e.key === 'ArrowUp' ||
          e.key === 'ArrowDown' ||
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 12 : 2;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        handleCommitTransform(
          new Set(selection.map((s) => s.id)),
          dx,
          dy,
          1,
          0,
          { x: 0, y: 0 }
        );
        return;
      }

      if (k === 'v') setActiveTool('select');
      else if (k === 'm') setActiveTool('mask');
      else if (k === 'b') setActiveTool('brush');
      else if (k === 's') setActiveTool('stamp');
      else if (k === 'p') setActiveTool('path');
      else if (k === 't') setActiveTool('text');
      else if (k === 'h') setActiveTool('pan');
      else if (k === 'e') {
        setActiveTool('effects');
        setPreferredTab('inspector');
      } else if (k === '0') fitMapToViewport();
      else if (k === '[') {
        if (activeTool === 'mask') {
          setSettings((s) => ({ ...s, mask: { ...s.mask, size: Math.max(8, s.mask.size - 12) } }));
        } else if (activeTool === 'brush') {
          setSettings((s) => ({
            ...s,
            brush: { ...s.brush, size: Math.max(16, s.brush.size - 14) },
          }));
        } else if (activeTool === 'stamp') {
          setSettings((s) => ({
            ...s,
            stamp:
              s.stamp.placementMode === 'single'
                ? { ...s.stamp, scale: Math.max(0.08, +(s.stamp.scale - 0.04).toFixed(2)) }
                : { ...s.stamp, areaRadius: Math.max(28, s.stamp.areaRadius - 14) },
          }));
        }
      } else if (k === ']') {
        if (activeTool === 'mask') {
          setSettings((s) => ({
            ...s,
            mask: { ...s.mask, size: Math.min(240, s.mask.size + 12) },
          }));
        } else if (activeTool === 'brush') {
          setSettings((s) => ({
            ...s,
            brush: { ...s.brush, size: Math.min(280, s.brush.size + 14) },
          }));
        } else if (activeTool === 'stamp') {
          setSettings((s) => ({
            ...s,
            stamp:
              s.stamp.placementMode === 'single'
                ? { ...s.stamp, scale: Math.min(1.4, +(s.stamp.scale + 0.04).toFixed(2)) }
                : { ...s.stamp, areaRadius: Math.min(340, s.stamp.areaRadius + 14) },
          }));
        }
      } else if (k === 'f' && activeTool === 'stamp') {
        setSettings((s) => ({ ...s, stamp: { ...s.stamp, flipX: !s.stamp.flipX } }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const autosaveLabel =
    autosaveStatus === 'saved'
      ? t.statusSaved
      : autosaveStatus === 'loaded'
        ? t.statusLoadedProject
        : autosaveStatus === 'autosave'
          ? t.statusAutoSave
          : autosaveStatus === 'imported'
            ? t.statusProjectLoaded
            : autosaveStatus === 'ready'
              ? t.statusReady
              : t.statusPreparing;

  return () => window.removeEventListener('keydown', onKeyDown);
  });

  const updateToolSettings = <K extends keyof ToolSettings>(
    tool: K,
    patch: Partial<ToolSettings[K]>
  ) => {
    setSettings((prev) => ({ ...prev, [tool]: { ...prev[tool], ...patch } }));
  };

  const handleUploadCustomAsset = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const id = `custom_${Date.now()}`;
      const name = file.name.replace(/\.[^.]+$/, '');
      const asset: StampAsset = {
        id,
        name,
        category: 'custom',
        pack: 'world',
        src: dataUrl,
        defaultScale: 0.35,
        tags: ['özel', 'custom', name.toLowerCase()],
        anchorY: 0.65,
      };
      assetManager.loadImage(dataUrl).catch(() => {});
      setCustomAssets((prev) => [...prev, asset]);
      setActiveTool('stamp');
      updateToolSettings('stamp', { assetId: id, scale: 0.35 });
    };
    reader.readAsDataURL(file);
  };

  const handleLoadProjectFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SerializedMapProject;
      if (!parsed || parsed.version !== 1) return;
      setCanvasDimensions(parsed.meta.width, parsed.meta.height);
      setMeta(parsed.meta);
      setCoastline(parsed.coastline);
      setEffects({ ...DEFAULT_EFFECTS, ...parsed.effects });
      setLayers(parsed.layers);
      setStamps(parsed.stamps);
      setPaths(parsed.paths);
      setTexts(parsed.texts);
      setCustomAssets(parsed.customAssets || []);
      setSelection([]);
      await Promise.all([
        loadDataUrlOntoCanvas(parsed.maskDataUrl, maskCanvasRef.current),
        loadDataUrlOntoCanvas(parsed.landPaintDataUrl, landPaintRef.current),
        loadDataUrlOntoCanvas(parsed.oceanPaintDataUrl, oceanPaintRef.current),
      ]);
      const cache = renderCoastlineLayers(maskCanvasRef.current, parsed.coastline, 0.5);
      setCoastlineCache(cache);
      setTerrainVersion((v) => v + 1);
      pushHistorySnapshot({
        rasterDirty: true,
        stamps: parsed.stamps,
        paths: parsed.paths,
        texts: parsed.texts,
      });
      setAutosaveStatus('imported');
      setTimeout(
        () =>
          fitMapToViewport(
            viewportRef.current.w,
            viewportRef.current.h,
            parsed.meta.width,
            parsed.meta.height
          ),
        40
      );
    } catch {
      alert(t.loadProjectError);
    }
  };

  const handleExportImage = (format: 'png' | 'jpeg', scale: 1 | 2) => {
    const outCanvas = createCanvas(meta.width * scale, meta.height * scale);
    const outCtx = outCanvas.getContext('2d')!;
    outCtx.scale(scale, scale);

    const fullCoast = coastline.enabled
      ? renderCoastlineLayers(maskCanvasRef.current, coastline, 1.0)
      : null;

    renderMapScene(
      outCtx,
      {
        meta,
        coastline,
        effects,
        layers,
        stamps,
        paths,
        texts,
        customAssets,
        maskCanvas: maskCanvasRef.current,
        landPaintCanvas: landPaintRef.current,
        oceanPaintCanvas: oceanPaintRef.current,
        coastlineCache: fullCoast,
      },
      null,
      null,
      true // Bake paper grain & color grading pixel-exact into exported PNG/JPG
    );

    const mime = format === 'png' ? 'image/png' : 'image/jpeg';
    const dataUrl = outCanvas.toDataURL(mime, format === 'jpeg' ? 0.94 : undefined);
    const a = document.createElement('a');
    const slug =
      meta.title
        .toLowerCase()
        .replace(/[^a-z0-9ğüşöçıİĞÜŞÖÇ]+/gi, '-')
        .replace(/^-|-$/g, '') || 'harita';
    a.href = dataUrl;
    a.download = `${slug}-${scale}x.${format === 'png' ? 'png' : 'jpg'}`;
    a.click();
  };

  const autosaveLabel =
    autosaveStatus === 'saved'
      ? t.statusSaved
      : autosaveStatus === 'loaded'
        ? t.statusLoadedProject
        : autosaveStatus === 'autosave'
          ? t.statusAutoSave
          : autosaveStatus === 'imported'
            ? t.statusProjectLoaded
            : autosaveStatus === 'ready'
              ? t.statusReady
              : t.statusPreparing;

  return (
    <div className="w-screen h-screen flex flex-col overflow-hidden bg-[#131417] text-[#e8eaed]">
      <TopBar
        meta={meta}
        onChangeTitle={(title) => setMeta((m) => ({ ...m, title }))}
        zoom={zoom}
        onZoomIn={() => {
          const nextZ = Math.min(8.0, +(zoom * 1.25).toFixed(2));
          const cx = viewportRef.current.w / 2;
          const cy = viewportRef.current.h / 2;
          const ratio = nextZ / zoom;
          setZoom(nextZ);
          setPan({ x: cx - (cx - pan.x) * ratio, y: cy - (cy - pan.y) * ratio });
        }}
        onZoomOut={() => {
          const nextZ = Math.max(0.12, +(zoom / 1.25).toFixed(2));
          const cx = viewportRef.current.w / 2;
          const cy = viewportRef.current.h / 2;
          const ratio = nextZ / zoom;
          setZoom(nextZ);
          setPan({ x: cx - (cx - pan.x) * ratio, y: cy - (cy - pan.y) * ratio });
        }}
        onFitView={() => fitMapToViewport()}
        canUndo={historyState.canUndo}
        canRedo={historyState.canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenGenerator={() => setNewMapOpen(true)}
        onOpenResize={() => setResizeOpen(true)}
        onSaveProject={() => downloadProjectFile(buildSerializedProject())}
        onLoadProject={handleLoadProjectFile}
        onOpenExport={() => setExportOpen(true)}
        rightPanelOpen={rightPanelOpen}
        onToggleRightPanel={() => setRightPanelOpen((o) => !o)}
        autosaveLabel={autosaveLabel}
      />

      <SubToolbar
        activeTool={activeTool}
        settings={settings}
        onUpdateSettings={updateToolSettings}
        effects={effects}
        onUpdateEffects={(patch) => setEffects((e) => ({ ...e, ...patch }))}
        customAssets={customAssets}
        selection={selection}
        onSelectAll={handleSelectAll}
        onSelectSameType={handleSelectSameType}
        onClearSelection={() => setSelection([])}
        onBulkDuplicate={handleBulkDuplicate}
        onBulkDelete={handleBulkDelete}
        onBulkFlip={handleBulkFlip}
      />

      <div className="flex-1 flex overflow-hidden">
        <ToolDock
          activeTool={activeTool}
          onSelectTool={(tool) => {
            setActiveTool(tool);
            if (tool === 'effects') {
              setRightPanelOpen(true);
              setPreferredTab('inspector');
            } else if (tool === 'stamp') {
              setRightPanelOpen(true);
              setPreferredTab('assets');
            }
          }}
        />

        <MapCanvas
          meta={meta}
          coastline={coastline}
          effects={effects}
          layers={layers}
          stamps={stamps}
          paths={paths}
          texts={texts}
          customAssets={customAssets}
          activeTool={activeTool}
          settings={settings}
          maskCanvas={maskCanvasRef.current}
          landPaintCanvas={landPaintRef.current}
          oceanPaintCanvas={oceanPaintRef.current}
          coastlineCache={coastlineCache}
          terrainVersion={terrainVersion}
          sceneVersion={sceneVersion}
          zoom={zoom}
          pan={pan}
          onChangeView={(nextZ, nextP) => {
            setZoom(nextZ);
            setPan(nextP);
          }}
          selection={selection}
          onChangeSelection={(sel) => {
            setSelection(sel);
            if (sel.length > 0 && rightPanelOpen) {
              setPreferredTab('inspector');
            }
          }}
          onAddStamps={(newOnes, commit = true) => {
            setStamps((prev) => {
              const next = [...prev, ...newOnes];
              if (commit) {
                pushHistorySnapshot({ rasterDirty: false, stamps: next });
              }
              return next;
            });
          }}
          onEraseStampsByIds={(ids) => {
            setStamps((prev) => {
              const next = prev.filter((s) => !ids.has(s.id));
              pushHistorySnapshot({ rasterDirty: false, stamps: next });
              return next;
            });
          }}
          onAddPath={(p) => {
            const next = [...paths, p];
            setPaths(next);
            pushHistorySnapshot({ rasterDirty: false, paths: next });
          }}
          onAddText={(t) => {
            const next = [...texts, t];
            setTexts(next);
            setSelection([{ id: t.id, kind: 'text' }]);
            pushHistorySnapshot({ rasterDirty: false, texts: next });
          }}
          onCommitTransform={handleCommitTransform}
          onQuickFlipSelected={handleBulkFlip}
          onQuickDuplicateSelected={handleBulkDuplicate}
          onQuickDeleteSelected={handleBulkDelete}
          onQuickScaleSelected={handleBulkScale}
          onMaskStrokeEnd={() => {
            rebuildCoastline(coastline, 0.5);
            pushHistorySnapshot({ rasterDirty: true });
          }}
          onPaintStrokeEnd={() => {
            setTerrainVersion((v) => v + 1);
            pushHistorySnapshot({ rasterDirty: true });
          }}
          onViewportResize={(w, h) => {
            const first = viewportRef.current.w === 1000 && viewportRef.current.h === 680;
            viewportRef.current = { w, h };
            if (first) fitMapToViewport(w, h);
          }}
        />

        {rightPanelOpen && (
          <RightPanel
            activeTool={activeTool}
            settings={settings}
            onUpdateSettings={updateToolSettings}
            meta={meta}
            onUpdateMeta={(patch) => setMeta((m) => ({ ...m, ...patch }))}
            coastline={coastline}
            onUpdateCoastline={(patch) => setCoastline((c) => ({ ...c, ...patch }))}
            effects={effects}
            onUpdateEffects={(patch) => setEffects((e) => ({ ...e, ...patch }))}
            activeStampId={settings.stamp.assetId}
            onSelectStampAsset={(asset) => {
              setActiveTool('stamp');
              const builtin = BUILTIN_STAMPS.find((b) => b.id === asset.id);
              const isSingle = Boolean(builtin?.isSingle);
              updateToolSettings('stamp', {
                assetId: asset.id,
                scale: builtin?.defaultScale ?? asset.defaultScale,
                placementMode: isSingle ? 'area' : 'single',
                autoVariant: isSingle,
              });
            }}
            customAssets={customAssets}
            onUploadCustomAsset={handleUploadCustomAsset}
            layers={layers}
            onToggleLayer={(key) =>
              setLayers((prev) => ({ ...prev, [key]: !prev[key] }))
            }
            stamps={stamps}
            texts={texts}
            paths={paths}
            selection={selection}
            onChangeSelection={(sel) => {
              setActiveTool('select');
              setSelection(sel);
            }}
            onUpdateSelectedStamps={(patch) => {
              const selIds = new Set(selection.map((s) => s.id));
              setStamps((prev) =>
                prev.map((s) => (selIds.has(s.id) ? { ...s, ...patch } : s))
              );
            }}
            onBulkScaleStamps={handleBulkScale}
            onUpdateSelectedTexts={(patch) => {
              const selIds = new Set(selection.map((s) => s.id));
              setTexts((prev) =>
                prev.map((t) => (selIds.has(t.id) ? { ...t, ...patch } : t))
              );
            }}
            onUpdateSelectedPaths={(patch) => {
              const selIds = new Set(selection.map((s) => s.id));
              setPaths((prev) =>
                prev.map((p) => (selIds.has(p.id) ? { ...p, ...patch } : p))
              );
            }}
            onBulkDuplicate={handleBulkDuplicate}
            onBulkDelete={handleBulkDelete}
            onBulkFlip={handleBulkFlip}
            onSelectSameType={handleSelectSameType}
            onClearPaint={() => {
              const target =
                settings.brush.target === 'land' ? landPaintRef.current : oceanPaintRef.current;
              target.getContext('2d')!.clearRect(0, 0, meta.width, meta.height);
              setTerrainVersion((v) => v + 1);
              pushHistorySnapshot({ rasterDirty: true });
            }}
            onFillLandmass={(mode) => {
              const mCtx = maskCanvasRef.current.getContext('2d')!;
              mCtx.clearRect(0, 0, meta.width, meta.height);
              if (mode === 'fill') {
                mCtx.fillStyle = '#ffffff';
                mCtx.fillRect(0, 0, meta.width, meta.height);
              }
              rebuildCoastline(coastline, 0.5);
              pushHistorySnapshot({ rasterDirty: true });
            }}
            onOpenResize={() => setResizeOpen(true)}
            preferredTab={preferredTab}
          />
        )}
      </div>

      <NewMapModal
        open={newMapOpen}
        onClose={() => setNewMapOpen(false)}
        onGenerateWorld={runWorldGeneration}
        onCreateBlank={handleCreateBlank}
      />

      <ResizeMapModal
        open={resizeOpen}
        onClose={() => setResizeOpen(false)}
        currentWidth={meta.width}
        currentHeight={meta.height}
        onResize={handleResizeMap}
      />

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        mapWidth={meta.width}
        mapHeight={meta.height}
        onExport={handleExportImage}
      />
    </div>
  );
}
