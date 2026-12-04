import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Grid3X3,
  ImagePlus,
  Layers,
  Maximize,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  BUILTIN_STAMPS,
  FRAME_STYLES,
  getStampLabel,
  getTextureLabel,
  MEDIEVAL_FONTS,
  STAMP_CATEGORIES,
  TEXTURE_ASSETS,
} from '../assets/catalog';
import { useI18n } from '../i18n/LanguageContext';
import type {
  CoastlineConfig,
  EffectsConfig,
  FilterPreset,
  FrameStyle,
  GridType,
  LayerVisibility,
  MapMeta,
  PathObject,
  SelectionItem,
  StampAsset,
  StampCategory,
  StampInstance,
  TextObject,
  ToolSettings,
  ToolType,
} from '../types/map';

interface RightPanelProps {
  activeTool: ToolType;
  settings: ToolSettings;
  onUpdateSettings: <K extends keyof ToolSettings>(
    tool: K,
    patch: Partial<ToolSettings[K]>
  ) => void;
  meta: MapMeta;
  onUpdateMeta: (patch: Partial<MapMeta>) => void;
  coastline: CoastlineConfig;
  onUpdateCoastline: (patch: Partial<CoastlineConfig>) => void;
  effects: EffectsConfig;
  onUpdateEffects: (patch: Partial<EffectsConfig>) => void;
  activeStampId: string;
  onSelectStampAsset: (asset: StampAsset) => void;
  customAssets: StampAsset[];
  onUploadCustomAsset: (file: File) => void;
  layers: LayerVisibility;
  onToggleLayer: (key: keyof LayerVisibility) => void;
  stamps: StampInstance[];
  texts: TextObject[];
  paths: PathObject[];
  selection: SelectionItem[];
  onChangeSelection: (sel: SelectionItem[]) => void;
  onUpdateSelectedStamps: (patch: Partial<StampInstance>) => void;
  onBulkScaleStamps: (factor: number) => void;
  onUpdateSelectedTexts: (patch: Partial<TextObject>) => void;
  onUpdateSelectedPaths: (patch: Partial<PathObject>) => void;
  onBulkDuplicate: () => void;
  onBulkDelete: () => void;
  onBulkFlip: () => void;
  onSelectSameType: () => void;
  onClearPaint: () => void;
  onFillLandmass: (mode: 'fill' | 'clear') => void;
  onOpenResize: () => void;
  preferredTab?: 'assets' | 'inspector' | 'layers';
}

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8d94a0] mt-4 mb-2 first:mt-0">
    {children}
  </div>
);

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step = 1, display, onChange }) => (
  <div className="mb-2.5">
    <div className="flex items-center justify-between text-[11px] mb-1">
      <span className="text-[#b4bac6]">{label}</span>
      <span className="font-mono text-[#e8eaed]">{display ?? value}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full"
    />
  </div>
);

export const RightPanel: React.FC<RightPanelProps> = ({
  activeTool,
  settings,
  onUpdateSettings,
  meta,
  onUpdateMeta,
  coastline,
  onUpdateCoastline,
  effects,
  onUpdateEffects,
  activeStampId,
  onSelectStampAsset,
  customAssets,
  onUploadCustomAsset,
  layers,
  onToggleLayer,
  stamps,
  texts,
  paths,
  selection,
  onChangeSelection,
  onUpdateSelectedStamps,
  onBulkScaleStamps,
  onUpdateSelectedTexts,
  onUpdateSelectedPaths,
  onBulkDuplicate,
  onBulkDelete,
  onBulkFlip,
  onSelectSameType,
  onClearPaint,
  onFillLandmass,
  onOpenResize,
  preferredTab,
}) => {
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<'assets' | 'inspector' | 'layers'>('assets');
  const [category, setCategory] = useState<StampCategory>('all');
  const [query, setQuery] = useState('');
  const uploadRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (preferredTab) setTab(preferredTab);
  }, [preferredTab]);

  const layerItems: { key: keyof LayerVisibility; label: string }[] = [
    { key: 'frame', label: t.layerFrame },
    { key: 'grid', label: t.layerGrid },
    { key: 'labels', label: t.layerLabels },
    { key: 'stamps', label: t.layerStamps },
    { key: 'paths', label: t.layerPaths },
    { key: 'rivers', label: t.layerRivers },
    { key: 'coastline', label: t.layerCoastline },
    { key: 'landmass', label: t.layerLandmass },
    { key: 'ocean', label: t.layerOcean },
  ];

  const allAssets = useMemo(
    () => [...BUILTIN_STAMPS, ...customAssets],
    [customAssets]
  );

  const filteredAssets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allAssets.filter((a) => {
      if (category === 'singles') {
        if (!a.isSingle) return false;
      } else if (category !== 'all' && a.category !== category) {
        return false;
      }
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        (a.nameEn && a.nameEn.toLowerCase().includes(q)) ||
        a.tags.some((tg) => tg.toLowerCase().includes(q))
      );
    });
  }, [allAssets, category, query]);

  const selectedIds = useMemo(() => new Set(selection.map((s) => s.id)), [selection]);
  const selectedStamps = useMemo(
    () => stamps.filter((s) => selectedIds.has(s.id)),
    [stamps, selectedIds]
  );
  const selectedTexts = useMemo(
    () => texts.filter((tx) => selectedIds.has(tx.id)),
    [texts, selectedIds]
  );
  const selectedPaths = useMemo(
    () => paths.filter((p) => selectedIds.has(p.id)),
    [paths, selectedIds]
  );

  const toggleObjectInSelection = (
    id: string,
    kind: 'stamp' | 'text' | 'path',
    additive: boolean
  ) => {
    if (additive) {
      if (selectedIds.has(id)) {
        onChangeSelection(selection.filter((s) => s.id !== id));
      } else {
        onChangeSelection([...selection, { id, kind }]);
      }
    } else {
      onChangeSelection([{ id, kind }]);
    }
  };

  return (
    <aside className="w-[304px] shrink-0 bg-[#1d1f23] border-l border-[#2c3038] flex flex-col overflow-hidden z-10">
      {/* 3-Tab Switcher */}
      <div className="grid grid-cols-3 border-b border-[#2c3038] bg-[#181a1e]">
        <button
          onClick={() => setTab('assets')}
          className={`py-2.5 text-[11px] font-medium flex items-center justify-center gap-1 border-b-2 transition-colors cursor-pointer ${
            tab === 'assets'
              ? 'border-[#e5a93b] text-white bg-[#1d1f23]'
              : 'border-transparent text-[#8d94a0] hover:text-white'
          }`}
        >
          <Grid3X3 className="w-3.5 h-3.5" />
          {t.tabAssets} ({allAssets.length})
        </button>
        <button
          onClick={() => setTab('inspector')}
          className={`py-2.5 text-[11px] font-medium flex items-center justify-center gap-1 border-b-2 transition-colors cursor-pointer ${
            tab === 'inspector'
              ? 'border-[#e5a93b] text-white bg-[#1d1f23]'
              : 'border-transparent text-[#8d94a0] hover:text-white'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          {t.tabSettings}
        </button>
        <button
          onClick={() => setTab('layers')}
          className={`py-2.5 text-[11px] font-medium flex items-center justify-center gap-1 border-b-2 transition-colors cursor-pointer ${
            tab === 'layers'
              ? 'border-[#e5a93b] text-white bg-[#1d1f23]'
              : 'border-transparent text-[#8d94a0] hover:text-white'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          {t.tabLayers} ({stamps.length + texts.length + paths.length})
        </button>
      </div>

      {/* TAB 1: ASSET LIBRARY (90+ Stamps) */}
      {tab === 'assets' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-2.5 border-b border-[#2c3038] space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#7c8390] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.searchStampsPlaceholder}
                className="w-full bg-[#15171a] border border-[#30343e] focus:border-[#e5a93b] rounded-md pl-8 pr-2.5 py-1.5 text-xs text-white outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {STAMP_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setCategory(cat.id)}
                  className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                    category === cat.id
                      ? 'bg-[#d99b38] text-[#141518]'
                      : 'bg-[#252830] text-[#9aa0ab] hover:text-white'
                  }`}
                >
                  {lang === 'en' ? cat.labelEn : cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5">
            <div className="grid grid-cols-3 gap-1.5">
              {filteredAssets.map((asset) => {
                const isSelected = activeStampId === asset.id;
                const label = getStampLabel(asset, lang);
                return (
                  <button
                    key={asset.id}
                    onClick={() => onSelectStampAsset(asset)}
                    title={label}
                    className={`group rounded-md p-1.5 flex flex-col items-center border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#2c303a] border-[#e5a93b]'
                        : 'bg-[#22252b] border-[#2e323b] hover:border-[#4b5160] hover:bg-[#282c34]'
                    }`}
                  >
                    <div
                      className={`w-full h-16 flex items-center justify-center p-1.5 rounded overflow-hidden ${
                        asset.category === 'parchment'
                          ? 'bg-[#e3d4b4]'
                          : 'bg-[#e8dcc2]/10'
                      }`}
                    >
                      <img
                        src={asset.src}
                        alt={label}
                        loading="lazy"
                        className="max-w-full max-h-full w-auto h-auto object-contain group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <span className="mt-1 text-[10px] text-[#c8cdd6] text-center leading-tight line-clamp-1 w-full">
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-2.5 border-t border-[#2c3038] bg-[#181a1e]">
            <button
              onClick={() => uploadRef.current?.click()}
              className="w-full py-1.5 rounded-md bg-[#252830] hover:bg-[#2f3440] border border-dashed border-[#444a57] text-[#d5d8de] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5 text-[#e5a93b]" />
              {t.uploadCustomStamp}
            </button>
            <input
              ref={uploadRef}
              type="file"
              accept="image/png,image/svg+xml,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUploadCustomAsset(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      )}

      {/* TAB 2: INSPECTOR, MULTI-SELECT BULK EDIT, FRAMES & EFFECTS */}
      {tab === 'inspector' && (
        <div className="flex-1 overflow-y-auto px-3.5 py-3 text-xs">
          {selection.length > 0 && (
            <div className="mb-4 pb-4 border-b border-[#2e323b]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#e5a93b]">
                  {t.selectedObjectsHeading(selection.length)}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={onBulkFlip}
                    title={t.flip}
                    className="p-1 rounded bg-[#252830] hover:bg-[#313641] text-[#d5d8de] cursor-pointer"
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={onBulkDuplicate}
                    title={t.duplicate}
                    className="p-1 rounded bg-[#252830] hover:bg-[#313641] text-[#d5d8de] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={onBulkDelete}
                    title={t.deleteTooltip}
                    className="p-1 rounded bg-[#362020] hover:bg-[#492727] text-[#f59c94] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {selectedStamps.length > 0 && (
                <div className="space-y-1.5">
                  {selectedStamps.length === 1 ? (
                    <SliderRow
                      label={t.stampScale}
                      value={selectedStamps[0].scale}
                      min={0.08}
                      max={1.8}
                      step={0.02}
                      display={`${Math.round(selectedStamps[0].scale * 100)}%`}
                      onChange={(scale) => onUpdateSelectedStamps({ scale })}
                    />
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5 mb-2">
                      <button
                        onClick={() => onBulkScaleStamps(0.9)}
                        className="py-1.5 rounded bg-[#252830] hover:bg-[#303540] border border-[#343944] text-[11px] cursor-pointer"
                      >
                        {t.shrinkAll}
                      </button>
                      <button
                        onClick={() => onBulkScaleStamps(1.1)}
                        className="py-1.5 rounded bg-[#252830] hover:bg-[#303540] border border-[#343944] text-[11px] cursor-pointer"
                      >
                        {t.growAll}
                      </button>
                    </div>
                  )}

                  <SliderRow
                    label={t.rotation}
                    value={selectedStamps[0].rotation}
                    min={-180}
                    max={180}
                    step={2}
                    display={`${selectedStamps[0].rotation}°`}
                    onChange={(rotation) => onUpdateSelectedStamps({ rotation })}
                  />
                  <SliderRow
                    label={t.opacity}
                    value={selectedStamps[0].opacity}
                    min={0.1}
                    max={1}
                    step={0.05}
                    display={`${Math.round(selectedStamps[0].opacity * 100)}%`}
                    onChange={(opacity) => onUpdateSelectedStamps({ opacity })}
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() =>
                        onUpdateSelectedStamps({
                          blendMode:
                            selectedStamps[0].blendMode === 'source-over'
                              ? 'multiply'
                              : 'source-over',
                        })
                      }
                      className="py-1.5 rounded bg-[#252830] hover:bg-[#303540] border border-[#343944] text-[11px] cursor-pointer"
                    >
                      {t.blendModeLabel(selectedStamps[0].blendMode === 'multiply')}
                    </button>
                    <button
                      onClick={onSelectSameType}
                      className="py-1.5 rounded bg-[#252830] hover:bg-[#303540] border border-[#343944] text-[11px] text-[#e5a93b] cursor-pointer"
                    >
                      {t.selectSameShort}
                    </button>
                  </div>
                </div>
              )}

              {selectedTexts.length > 0 && (
                <div className="mt-3 space-y-2">
                  {selectedTexts.length === 1 && (
                    <input
                      type="text"
                      value={selectedTexts[0].text}
                      onChange={(e) => onUpdateSelectedTexts({ text: e.target.value })}
                      className="w-full bg-[#15171a] border border-[#32363f] rounded px-2 py-1.5 text-xs text-white outline-none focus:border-[#e5a93b]"
                    />
                  )}
                  <select
                    value={selectedTexts[0].fontFamily}
                    onChange={(e) => onUpdateSelectedTexts({ fontFamily: e.target.value })}
                    className="w-full bg-[#22252b] border border-[#32363f] rounded px-2 py-1 text-xs text-white"
                  >
                    {MEDIEVAL_FONTS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {lang === 'en' ? f.labelEn : f.label}
                      </option>
                    ))}
                  </select>
                  <SliderRow
                    label={t.fontSize}
                    value={selectedTexts[0].fontSize}
                    min={10}
                    max={72}
                    display={`${selectedTexts[0].fontSize}px`}
                    onChange={(fontSize) => onUpdateSelectedTexts({ fontSize })}
                  />
                  <SliderRow
                    label={t.arcCurvature}
                    value={selectedTexts[0].arc}
                    min={-90}
                    max={90}
                    step={2}
                    display={`${selectedTexts[0].arc}°`}
                    onChange={(arc) => onUpdateSelectedTexts({ arc })}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center justify-between bg-[#22252b] px-2 py-1 rounded border border-[#30343e]">
                      <span className="text-[11px] text-[#9aa0ab]">{t.fillColor}</span>
                      <input
                        type="color"
                        value={selectedTexts[0].color}
                        onChange={(e) => onUpdateSelectedTexts({ color: e.target.value })}
                        className="w-6 h-5 bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between bg-[#22252b] px-2 py-1 rounded border border-[#30343e]">
                      <span className="text-[11px] text-[#9aa0ab]">{t.strokeColor}</span>
                      <input
                        type="color"
                        value={selectedTexts[0].strokeColor}
                        onChange={(e) =>
                          onUpdateSelectedTexts({ strokeColor: e.target.value })
                        }
                        className="w-6 h-5 bg-transparent cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              )}

              {selectedPaths.length > 0 && (
                <div className="mt-3">
                  <SliderRow
                    label={t.pathWidth}
                    value={selectedPaths[0].width}
                    min={1.5}
                    max={24}
                    step={0.5}
                    display={`${selectedPaths[0].width}px`}
                    onChange={(width) => onUpdateSelectedPaths({ width })}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[#b4bac6]">{t.color}</span>
                    <input
                      type="color"
                      value={selectedPaths[0].color}
                      onChange={(e) => onUpdateSelectedPaths({ color: e.target.value })}
                      className="w-7 h-5 bg-transparent cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTool === 'mask' && (
            <div className="mb-4 pb-3 border-b border-[#2e323b]">
              <SectionLabel>{t.terrainQuickActions}</SectionLabel>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => onFillLandmass('fill')}
                  className="py-1.5 rounded bg-[#252830] hover:bg-[#303540] border border-[#343944] text-[11px] cursor-pointer"
                >
                  {t.fillAllLand}
                </button>
                <button
                  onClick={() => onFillLandmass('clear')}
                  className="py-1.5 rounded bg-[#252830] hover:bg-[#382323] border border-[#343944] text-[11px] cursor-pointer"
                >
                  {t.clearAllOcean}
                </button>
              </div>
            </div>
          )}

          {activeTool === 'brush' && (
            <div className="mb-4 pb-3 border-b border-[#2e323b]">
              <SectionLabel>{t.biomePainting}</SectionLabel>
              <button
                onClick={onClearPaint}
                className="w-full py-1.5 rounded bg-[#252830] hover:bg-[#382323] border border-[#343944] text-[11px] cursor-pointer"
              >
                {t.clearActivePaint}
              </button>
            </div>
          )}

          {activeTool === 'stamp' && (
            <div className="mb-4 pb-3 border-b border-[#2e323b]">
              <SectionLabel>{t.stampFineTuning}</SectionLabel>
              <SliderRow
                label={t.areaSize}
                value={settings.stamp.areaRadius}
                min={28}
                max={340}
                step={4}
                display={`${settings.stamp.areaRadius}px`}
                onChange={(areaRadius) => onUpdateSettings('stamp', { areaRadius })}
              />
              <SliderRow
                label={t.density}
                value={settings.stamp.density}
                min={0.1}
                max={1}
                step={0.05}
                display={`${Math.round(settings.stamp.density * 100)}%`}
                onChange={(density) => onUpdateSettings('stamp', { density })}
              />
              <SliderRow
                label={t.rotation}
                value={settings.stamp.rotation}
                min={-180}
                max={180}
                step={5}
                display={`${settings.stamp.rotation}°`}
                onChange={(rotation) => onUpdateSettings('stamp', { rotation })}
              />
              <SliderRow
                label={t.opacity}
                value={settings.stamp.opacity}
                min={0.15}
                max={1}
                step={0.05}
                display={`${Math.round(settings.stamp.opacity * 100)}%`}
                onChange={(opacity) => onUpdateSettings('stamp', { opacity })}
              />
              <SliderRow
                label={t.scatterJitter}
                value={settings.stamp.scatterJitter}
                min={0}
                max={0.45}
                step={0.05}
                display={`±${Math.round(settings.stamp.scatterJitter * 100)}%`}
                onChange={(scatterJitter) =>
                  onUpdateSettings('stamp', { scatterJitter })
                }
              />
              <div className="grid grid-cols-2 gap-1.5 mt-1">
                <button
                  onClick={() => onUpdateSettings('stamp', { blendMode: 'source-over' })}
                  className={`py-1.5 rounded border text-[11px] cursor-pointer ${
                    settings.stamp.blendMode === 'source-over'
                      ? 'bg-[#2c303a] border-[#e5a93b] text-white'
                      : 'bg-[#22252b] border-[#30343e] text-[#9aa0ab]'
                  }`}
                >
                  {t.blendNormal}
                </button>
                <button
                  onClick={() => onUpdateSettings('stamp', { blendMode: 'multiply' })}
                  className={`py-1.5 rounded border text-[11px] cursor-pointer ${
                    settings.stamp.blendMode === 'multiply'
                      ? 'bg-[#2c303a] border-[#e5a93b] text-white'
                      : 'bg-[#22252b] border-[#30343e] text-[#9aa0ab]'
                  }`}
                >
                  {t.blendMultiply}
                </button>
              </div>
            </div>
          )}

          {/* Canvas Dimensions Quick Button */}
          <SectionLabel>{t.canvasAndSize}</SectionLabel>
          <button
            onClick={onOpenResize}
            className="w-full py-2 px-3 rounded-md bg-[#252830] hover:bg-[#2f3440] border border-[#343944] flex items-center justify-between text-xs cursor-pointer mb-3"
          >
            <span className="flex items-center gap-1.5 text-[#d5d8de]">
              <Maximize className="w-3.5 h-3.5 text-[#e5a93b]" />
              {t.changeMapSize}
            </span>
            <span className="font-mono text-[11px] text-[#8d94a0]">
              {meta.width}×{meta.height}
            </span>
          </button>

          {/* Cartographic Frames (7 styles) */}
          <SectionLabel>{t.mapFrame}</SectionLabel>
          <div className="grid grid-cols-2 gap-1.5 mb-2.5">
            {FRAME_STYLES.map((f) => (
              <button
                key={f.id}
                onClick={() => onUpdateEffects({ frameStyle: f.id as FrameStyle })}
                className={`p-2 rounded-md border text-left transition-colors cursor-pointer ${
                  effects.frameStyle === f.id
                    ? 'bg-[#2a2e38] border-[#e5a93b] text-white'
                    : 'bg-[#22252b] border-[#30343e] text-[#b4bac6] hover:border-[#454b58]'
                }`}
              >
                <div className="text-[11px] font-medium leading-tight">
                  {lang === 'en' ? f.labelEn : f.label}
                </div>
                <div className="text-[9px] text-[#7c8390] mt-0.5 leading-tight">
                  {lang === 'en' ? f.descEn : f.desc}
                </div>
              </button>
            ))}
          </div>

          {effects.frameStyle !== 'none' && (
            <div className="space-y-2 mb-3">
              <SliderRow
                label={t.frameThickness}
                value={effects.frameThickness}
                min={0.6}
                max={1.8}
                step={0.1}
                display={`${Math.round(effects.frameThickness * 100)}%`}
                onChange={(frameThickness) => onUpdateEffects({ frameThickness })}
              />
              <div className="flex items-center justify-between bg-[#22252b] px-2.5 py-1.5 rounded border border-[#30343e]">
                <span className="text-[11px] text-[#b4bac6]">{t.frameAccentColor}</span>
                <input
                  type="color"
                  value={effects.frameColor}
                  onChange={(e) => onUpdateEffects({ frameColor: e.target.value })}
                  className="w-7 h-5 bg-transparent cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* Base Textures */}
          <SectionLabel>{t.baseTextures}</SectionLabel>
          <div className="grid grid-cols-2 gap-2 mb-3">
            <div>
              <div className="text-[10px] text-[#8d94a0] mb-1">{t.baseLand}</div>
              <select
                value={meta.baseLandTexture}
                onChange={(e) => onUpdateMeta({ baseLandTexture: e.target.value })}
                className="w-full bg-[#22252b] border border-[#32363f] rounded px-1.5 py-1 text-[11px] text-white"
              >
                {TEXTURE_ASSETS.filter((tx) => tx.target === 'land').map((tx) => (
                  <option key={tx.id} value={tx.id}>
                    {getTextureLabel(tx, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="text-[10px] text-[#8d94a0] mb-1">{t.baseOcean}</div>
              <select
                value={meta.baseOceanTexture}
                onChange={(e) => onUpdateMeta({ baseOceanTexture: e.target.value })}
                className="w-full bg-[#22252b] border border-[#32363f] rounded px-1.5 py-1 text-[11px] text-white"
              >
                {TEXTURE_ASSETS.filter((tx) => tx.target === 'ocean').map((tx) => (
                  <option key={tx.id} value={tx.id}>
                    {getTextureLabel(tx, lang)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Coastline */}
          <SectionLabel>{t.coastlineAndRipples}</SectionLabel>
          <label className="flex items-center justify-between mb-2 cursor-pointer">
            <span className="text-[#b4bac6]">{t.coastalRipples}</span>
            <input
              type="checkbox"
              checked={coastline.rippleEnabled}
              onChange={(e) => onUpdateCoastline({ rippleEnabled: e.target.checked })}
              className="accent-[#e5a93b]"
            />
          </label>
          <SliderRow
            label={t.coastlineWidth}
            value={coastline.outlineWidth}
            min={0.5}
            max={5}
            step={0.5}
            display={`${coastline.outlineWidth}px`}
            onChange={(outlineWidth) => onUpdateCoastline({ outlineWidth })}
          />
          {coastline.rippleEnabled && (
            <>
              <SliderRow
                label={t.rippleCount}
                value={coastline.rippleCount}
                min={1}
                max={5}
                onChange={(rippleCount) => onUpdateCoastline({ rippleCount })}
              />
              <SliderRow
                label={t.rippleSpacing}
                value={coastline.rippleSpacing}
                min={5}
                max={18}
                display={`${coastline.rippleSpacing}px`}
                onChange={(rippleSpacing) => onUpdateCoastline({ rippleSpacing })}
              />
            </>
          )}

          {/* Filters & Grid */}
          <SectionLabel>{t.atmosphereFilter}</SectionLabel>
          <div className="grid grid-cols-2 gap-1.5 mb-2.5">
            {(
              [
                ['classic', t.filterClassic],
                ['parchment', t.filterParchment],
                ['vintage', t.filterVintage],
                ['grimdark', t.filterGrimdark],
                ['none', t.filterNone],
              ] as [FilterPreset, string][]
            ).map(([pr, lbl]) => (
              <button
                key={pr}
                onClick={() => onUpdateEffects({ filterPreset: pr })}
                className={`py-1.5 rounded border text-[11px] cursor-pointer ${
                  effects.filterPreset === pr
                    ? 'bg-[#2c303a] border-[#e5a93b] text-white'
                    : 'bg-[#22252b] border-[#30343e] text-[#9aa0ab]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <SliderRow
            label={t.vignette}
            value={effects.vignetteStrength}
            min={0}
            max={1}
            step={0.05}
            display={`${Math.round(effects.vignetteStrength * 100)}%`}
            onChange={(vignetteStrength) => onUpdateEffects({ vignetteStrength })}
          />
          <SliderRow
            label={t.paperGrain}
            value={effects.paperGrainOpacity}
            min={0}
            max={0.45}
            step={0.02}
            display={`${Math.round(effects.paperGrainOpacity * 100)}%`}
            onChange={(paperGrainOpacity) => onUpdateEffects({ paperGrainOpacity })}
          />

          <label className="flex items-center justify-between py-1.5 cursor-pointer">
            <span className="text-[#b4bac6]">{t.rhumbLines}</span>
            <input
              type="checkbox"
              checked={effects.rhumbLines}
              onChange={(e) => onUpdateEffects({ rhumbLines: e.target.checked })}
              className="accent-[#e5a93b]"
            />
          </label>

          <SectionLabel>{t.mapGrid}</SectionLabel>
          <div className="grid grid-cols-3 gap-1 mb-2.5">
            {(
              [
                ['none', t.gridOff],
                ['square', t.gridSquare],
                ['hex', t.gridHex],
              ] as [GridType, string][]
            ).map(([gt, lbl]) => (
              <button
                key={gt}
                onClick={() => onUpdateEffects({ gridType: gt })}
                className={`py-1.5 rounded border text-[11px] cursor-pointer ${
                  effects.gridType === gt
                    ? 'bg-[#2c303a] border-[#e5a93b] text-white'
                    : 'bg-[#22252b] border-[#30343e] text-[#9aa0ab]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          {effects.gridType !== 'none' && (
            <>
              <SliderRow
                label={t.gridSize}
                value={effects.gridSize}
                min={32}
                max={180}
                step={4}
                display={`${effects.gridSize}px`}
                onChange={(gridSize) => onUpdateEffects({ gridSize })}
              />
              <SliderRow
                label={t.gridOpacity}
                value={effects.gridOpacity}
                min={0.05}
                max={0.65}
                step={0.05}
                display={`${Math.round(effects.gridOpacity * 100)}%`}
                onChange={(gridOpacity) => onUpdateEffects({ gridOpacity })}
              />
            </>
          )}
        </div>
      )}

      {/* TAB 3: LAYERS & MULTI-SELECT OBJECT LIST */}
      {tab === 'layers' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          <div>
            <SectionLabel>{t.layerVisibility}</SectionLabel>
            <div className="space-y-1">
              {layerItems.map((item) => {
                const visible = layers[item.key];
                return (
                  <button
                    key={item.key}
                    onClick={() => onToggleLayer(item.key)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border text-xs cursor-pointer ${
                      visible
                        ? 'bg-[#22252b] border-[#30343e] text-[#e8eaed]'
                        : 'bg-[#181a1e] border-transparent text-[#646b78]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {visible ? (
                      <Eye className="w-3.5 h-3.5 text-[#e5a93b]" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-[#646b78]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8d94a0]">
                {t.objectsMultiHint}
              </span>
              {selection.length > 0 && (
                <button
                  onClick={onBulkDelete}
                  className="text-[10px] text-[#f0766c] hover:underline cursor-pointer"
                >
                  {t.deleteSelectedCount(selection.length)}
                </button>
              )}
            </div>
            <div className="space-y-1 max-h-[340px] overflow-y-auto pr-1">
              {texts.map((tx) => (
                <div
                  key={tx.id}
                  onClick={(e) => toggleObjectInSelection(tx.id, 'text', e.shiftKey)}
                  className={`flex items-center justify-between px-2 py-1.5 rounded border text-xs cursor-pointer ${
                    selectedIds.has(tx.id)
                      ? 'bg-[#2c303a] border-[#e5a93b]'
                      : 'bg-[#22252b] border-[#2e323b] hover:bg-[#282c34]'
                  }`}
                >
                  <span className="truncate text-[#e5a93b]">T • {tx.text}</span>
                </div>
              ))}

              {paths.map((p, idx) => (
                <div
                  key={p.id}
                  onClick={(e) => toggleObjectInSelection(p.id, 'path', e.shiftKey)}
                  className={`flex items-center justify-between px-2 py-1.5 rounded border text-xs cursor-pointer ${
                    selectedIds.has(p.id)
                      ? 'bg-[#2c303a] border-[#e5a93b]'
                      : 'bg-[#22252b] border-[#2e323b] hover:bg-[#282c34]'
                  }`}
                >
                  <span className="truncate text-[#9ec4d6]">
                    {p.kind === 'river'
                      ? t.pathRiver
                      : p.kind === 'road'
                        ? t.pathRoad
                        : p.kind === 'sea_route'
                          ? t.pathSeaRoute
                          : t.pathBorderShort}{' '}
                    #{idx + 1}
                  </span>
                </div>
              ))}

              {[...stamps].reverse().map((st) => {
                const asset = allAssets.find((a) => a.id === st.assetId);
                return (
                  <div
                    key={st.id}
                    onClick={(e) => toggleObjectInSelection(st.id, 'stamp', e.shiftKey)}
                    className={`flex items-center justify-between px-2 py-1.5 rounded border text-xs cursor-pointer ${
                      selectedIds.has(st.id)
                        ? 'bg-[#2c303a] border-[#e5a93b]'
                        : 'bg-[#22252b] border-[#2e323b] hover:bg-[#282c34]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {asset && (
                        <img
                          src={asset.src}
                          alt=""
                          className="w-4 h-4 object-contain shrink-0"
                        />
                      )}
                      <span className="truncate text-[#d5d8de]">
                        {asset ? getStampLabel(asset, lang) : st.assetId}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
