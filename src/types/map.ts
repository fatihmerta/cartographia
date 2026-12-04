export type MapMode = 'world' | 'regional' | 'city' | 'battle';

export type ToolType =
  | 'mask'
  | 'brush'
  | 'stamp'
  | 'path'
  | 'text'
  | 'select'
  | 'pan'
  | 'effects';

export type StampCategory =
  | 'all'
  | 'singles'
  | 'parchment'
  | 'mountains'
  | 'forests'
  | 'settlements'
  | 'landmarks'
  | 'wonders'
  | 'nautical'
  | 'custom';

export interface StampAsset {
  id: string;
  name: string;
  nameEn?: string;
  category: Exclude<StampCategory, 'all' | 'singles'>;
  pack: MapMode;
  src: string;
  defaultScale: number;
  tags: string[];
  /** Vertical anchor (0.5 = center, 0.75 = near base for isometric Y-sorting) */
  anchorY: number;
  /** True for modular individual trees/peaks ideal for Inkarnate Area Brush */
  isSingle?: boolean;
  /** Variant group id so Area Brush & Single clicks cycle matching variants naturally */
  stampSet?: string;
}

export interface TextureAsset {
  id: string;
  name: string;
  nameEn: string;
  target: 'land' | 'ocean';
  src: string;
  previewColor: string;
}

export interface StampInstance {
  id: string;
  assetId: string;
  x: number;
  y: number;
  scale: number;
  rotation: number; // degrees
  flipX: boolean;
  opacity: number;
  blendMode: 'source-over' | 'multiply';
  customSrc?: string;
  name?: string;
}

export type PathKind = 'river' | 'road' | 'sea_route' | 'border';
export type TerrainLock = 'any' | 'land' | 'sea';

export interface Point {
  x: number;
  y: number;
}

export interface PathObject {
  id: string;
  kind: PathKind;
  points: Point[];
  width: number;
  color: string;
  opacity: number;
  dashed: boolean;
  tapered: boolean;
  terrainLock?: TerrainLock;
}

export type TextStylePreset = 'kingdom' | 'region' | 'city' | 'ocean' | 'banner';

export interface TextObject {
  id: string;
  text: string;
  x: number;
  y: number;
  fontFamily: string;
  fontSize: number;
  color: string;
  strokeColor: string;
  strokeWidth: number;
  letterSpacing: number;
  arc: number; // -90 to 90 degrees
  rotation: number;
  preset: TextStylePreset;
  bold: boolean;
  italic: boolean;
  opacity: number;
}

export type SelectableKind = 'stamp' | 'text' | 'path';

export interface SelectionItem {
  id: string;
  kind: SelectableKind;
}

export interface CoastlineConfig {
  enabled: boolean;
  outlineColor: string;
  outlineWidth: number;
  rippleEnabled: boolean;
  rippleColor: string;
  rippleCount: number;
  rippleSpacing: number;
  coastalGlowColor: string;
  coastalGlowOpacity: number;
  innerShadowColor: string;
  innerShadowOpacity: number;
}

export type FilterPreset = 'classic' | 'parchment' | 'grimdark' | 'vintage' | 'none';
export type GridType = 'none' | 'square' | 'hex';
export type FrameStyle =
  | 'none'
  | 'classic'
  | 'ornate'
  | 'royal_filigree'
  | 'parchment_torn'
  | 'woodcut'
  | 'compass_atlas';

export interface EffectsConfig {
  filterPreset: FilterPreset;
  vignetteStrength: number; // 0..1
  paperGrainOpacity: number; // 0..0.45
  rhumbLines: boolean;
  rhumbOpacity: number;
  frameStyle: FrameStyle;
  frameColor: string;
  frameThickness: number; // 0.6..1.8
  gridType: GridType;
  gridSize: number;
  gridOpacity: number;
  gridColor: string;
}

export interface LayerVisibility {
  ocean: boolean;
  landmass: boolean;
  coastline: boolean;
  rivers: boolean;
  paths: boolean;
  stamps: boolean;
  labels: boolean;
  grid: boolean;
  frame: boolean;
}

export interface MapMeta {
  title: string;
  width: number;
  height: number;
  mode: MapMode;
  baseLandTexture: string;
  baseOceanTexture: string;
}

export type WorldPreset =
  | 'continents'
  | 'pangea'
  | 'archipelago'
  | 'inland_sea'
  | 'twin_continents';

export interface WorldGenOptions {
  preset: WorldPreset;
  seed: number;
  seaLevel: number;
  roughness: number;
  autoBiomes: boolean;
  autoStamps: boolean;
  style: 'fantasy' | 'parchment';
  width: number;
  height: number;
}

export interface ToolSettings {
  mask: {
    mode: 'add' | 'subtract';
    size: number;
    roughness: number;
    shape: 'organic' | 'circle' | 'square';
  };
  brush: {
    target: 'land' | 'ocean';
    textureId: string;
    size: number;
    softness: number;
    opacity: number;
    textureScale: number;
  };
  stamp: {
    assetId: string;
    scale: number;
    rotation: number;
    flipX: boolean;
    opacity: number;
    blendMode: 'source-over' | 'multiply';
    placementMode: 'single' | 'area' | 'erase';
    areaRadius: number; // 30..360 px
    density: number; // 0.1..1.0
    scatterJitter: number; // random scale/flip variation
    autoVariant: boolean; // cycle variants within stampSet (or category fallback)
    terrainLock: TerrainLock;
  };
  path: {
    kind: PathKind;
    width: number;
    color: string;
    opacity: number;
    dashed: boolean;
    tapered: boolean;
    terrainLock: TerrainLock;
  };
  text: {
    text: string;
    preset: TextStylePreset;
    fontFamily: string;
    fontSize: number;
    color: string;
    strokeColor: string;
    strokeWidth: number;
    letterSpacing: number;
    arc: number;
    bold: boolean;
    italic: boolean;
  };
}

export interface SerializedMapProject {
  version: 1;
  savedAt: string;
  meta: MapMeta;
  coastline: CoastlineConfig;
  effects: EffectsConfig;
  layers: LayerVisibility;
  stamps: StampInstance[];
  paths: PathObject[];
  texts: TextObject[];
  customAssets: StampAsset[];
  maskDataUrl: string;
  landPaintDataUrl: string;
  oceanPaintDataUrl: string;
}
