import { BUILTIN_STAMPS, TEXTURE_ASSETS } from '../assets/catalog';

class AssetManager {
  private images = new Map<string, HTMLImageElement>();
  private loading = new Map<string, Promise<HTMLImageElement>>();
  private listeners = new Set<() => void>();

  onLoad(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify() {
    for (const cb of this.listeners) cb();
  }

  loadImage(src: string): Promise<HTMLImageElement> {
    const cached = this.images.get(src);
    if (cached && cached.complete && cached.naturalWidth > 0) {
      return Promise.resolve(cached);
    }
    const existing = this.loading.get(src);
    if (existing) return existing;

    const promise = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        this.images.set(src, img);
        this.loading.delete(src);
        this.notify();
        resolve(img);
      };
      img.onerror = (err) => {
        this.loading.delete(src);
        reject(err);
      };
      img.src = src;
    });
    this.loading.set(src, promise);
    return promise;
  }

  getImage(src: string): HTMLImageElement | null {
    const img = this.images.get(src);
    if (img && img.complete && img.naturalWidth > 0) return img;
    if (!this.loading.has(src)) {
      this.loadImage(src).catch(() => {});
    }
    return null;
  }

  async preloadCoreAssets(): Promise<void> {
    const texPromises = TEXTURE_ASSETS.map((t) => this.loadImage(t.src).catch(() => null));
    const stampPromises = BUILTIN_STAMPS.map((s) => this.loadImage(s.src).catch(() => null));
    await Promise.all([...texPromises, ...stampPromises]);
  }
}

export const assetManager = new AssetManager();
