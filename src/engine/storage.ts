import type {
  CoastlineConfig,
  EffectsConfig,
  LayerVisibility,
  MapMeta,
  PathObject,
  SerializedMapProject,
  StampAsset,
  StampInstance,
  TextObject,
} from '../types/map';

const DB_NAME = 'cartographia_studio_db';
const STORE_NAME = 'projects';
const AUTOSAVE_KEY = 'autosave_v2';
const LEGACY_KEY = 'autosave_current';

export interface AutosaveBlobRecord {
  version: 2;
  savedAt: string;
  meta: MapMeta;
  coastline: CoastlineConfig;
  effects: EffectsConfig;
  layers: LayerVisibility;
  stamps: StampInstance[];
  paths: PathObject[];
  texts: TextObject[];
  customAssets: StampAsset[];
  maskBlob: Blob | null;
  landPaintBlob: Blob | null;
  oceanPaintBlob: Blob | null;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function canvasToBlobAsync(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export async function saveAutosaveRecord(record: AutosaveBlobRecord): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record, AUTOSAVE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadAutosaveProject(): Promise<
  AutosaveBlobRecord | SerializedMapProject | null
> {
  try {
    const db = await openDB();
    const v2 = await new Promise<AutosaveBlobRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(AUTOSAVE_KEY);
      req.onsuccess = () => resolve((req.result as AutosaveBlobRecord) || null);
      req.onerror = () => reject(req.error);
    });
    if (v2) {
      db.close();
      return v2;
    }
    const legacy = await new Promise<SerializedMapProject | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(LEGACY_KEY);
      req.onsuccess = () => resolve((req.result as SerializedMapProject) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return legacy;
  } catch {
    return null;
  }
}

export function downloadProjectFile(project: SerializedMapProject) {
  const json = JSON.stringify(project);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug =
    project.meta.title
      .toLowerCase()
      .replace(/[^a-z0-9ğüşöçıİĞÜŞÖÇ]+/gi, '-')
      .replace(/^-|-$/g, '') || 'harita';
  a.href = url;
  a.download = `${slug}.harita.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function loadDataUrlOntoCanvas(
  dataUrl: string,
  canvas: HTMLCanvasElement
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!dataUrl) {
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      resolve();
      return;
    }
    const img = new Image();
    img.onload = () => {
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve();
    };
    img.onerror = reject;
    img.src = dataUrl;
  });
}

export async function loadBlobOntoCanvas(
  blob: Blob | null,
  canvas: HTMLCanvasElement
): Promise<void> {
  if (!blob) {
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    return;
  }
  const url = URL.createObjectURL(blob);
  try {
    await loadDataUrlOntoCanvas(url, canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}
