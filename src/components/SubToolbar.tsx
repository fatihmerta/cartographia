import React from 'react';
import {
  Copy,
  Eraser,
  FlipHorizontal2,
  Minus,
  Mountain,
  Plus,
  Shuffle,
  Sparkles,
  Trash2,
  Waves,
} from 'lucide-react';
import {
  BUILTIN_STAMPS,
  FRAME_STYLES,
  getStampLabel,
  getTextureLabel,
  MEDIEVAL_FONTS,
  TEXTURE_ASSETS,
} from '../assets/catalog';
import { useI18n } from '../i18n/LanguageContext';
import type {
  EffectsConfig,
  FrameStyle,
  PathKind,
  SelectionItem,
  StampAsset,
  TextStylePreset,
  ToolSettings,
  ToolType,
} from '../types/map';

interface SubToolbarProps {
  activeTool: ToolType;
  settings: ToolSettings;
  onUpdateSettings: <K extends keyof ToolSettings>(
    tool: K,
    patch: Partial<ToolSettings[K]>
  ) => void;
  effects: EffectsConfig;
  onUpdateEffects: (patch: Partial<EffectsConfig>) => void;
  customAssets: StampAsset[];
  selection: SelectionItem[];
  onSelectAll: () => void;
  onSelectSameType: () => void;
  onClearSelection: () => void;
  onBulkDuplicate: () => void;
  onBulkDelete: () => void;
  onBulkFlip: () => void;
}

export const SubToolbar: React.FC<SubToolbarProps> = ({
  activeTool,
  settings,
  onUpdateSettings,
  effects,
  onUpdateEffects,
  customAssets,
  selection,
  onSelectAll,
  onSelectSameType,
  onClearSelection,
  onBulkDuplicate,
  onBulkDelete,
  onBulkFlip,
}) => {
  const { lang, t } = useI18n();
  const allAssets = React.useMemo(
    () => [...BUILTIN_STAMPS, ...customAssets],
    [customAssets]
  );
  const activeStamp = allAssets.find((a) => a.id === settings.stamp.assetId);

  const applyPathPreset = (kind: PathKind) => {
    const presets: Record<PathKind, Partial<ToolSettings['path']>> = {
      river: {
        kind: 'river',
        width: 7,
        color: '#4c7c8f',
        opacity: 0.92,
        dashed: false,
        tapered: true,
        terrainLock: 'land',
      },
      road: {
        kind: 'road',
        width: 3,
        color: '#5a3a1e',
        opacity: 0.82,
        dashed: true,
        tapered: false,
        terrainLock: 'land',
      },
      sea_route: {
        kind: 'sea_route',
        width: 2.5,
        color: '#e8d7b2',
        opacity: 0.72,
        dashed: true,
        tapered: false,
        terrainLock: 'sea',
      },
      border: {
        kind: 'border',
        width: 3.5,
        color: '#9e2b25',
        opacity: 0.78,
        dashed: true,
        tapered: false,
        terrainLock: 'land',
      },
    };
    onUpdateSettings('path', presets[kind]);
  };

  const applyTextPreset = (preset: TextStylePreset) => {
    const map: Record<TextStylePreset, Partial<ToolSettings['text']>> = {
      kingdom: {
        preset: 'kingdom',
        fontFamily: 'Cinzel Decorative',
        fontSize: 32,
        color: '#28170a',
        strokeColor: '#efe1c1',
        strokeWidth: 4.5,
        letterSpacing: 5,
        arc: 12,
        bold: true,
        italic: false,
      },
      region: {
        preset: 'region',
        fontFamily: 'Cinzel',
        fontSize: 22,
        color: '#3a2412',
        strokeColor: '#f2e6cb',
        strokeWidth: 3.5,
        letterSpacing: 3,
        arc: 0,
        bold: false,
        italic: false,
      },
      city: {
        preset: 'city',
        fontFamily: 'Cinzel',
        fontSize: 17,
        color: '#221409',
        strokeColor: '#f7eed9',
        strokeWidth: 3.5,
        letterSpacing: 1.5,
        arc: 0,
        bold: true,
        italic: false,
      },
      ocean: {
        preset: 'ocean',
        fontFamily: 'Cormorant Garamond',
        fontSize: 28,
        color: '#e5dac0',
        strokeColor: '#1a303d',
        strokeWidth: 3.5,
        letterSpacing: 8,
        arc: -15,
        bold: false,
        italic: true,
      },
      banner: {
        preset: 'banner',
        fontFamily: 'Cinzel',
        fontSize: 20,
        color: '#2a180a',
        strokeColor: '#f0dfbc',
        strokeWidth: 0,
        letterSpacing: 3,
        arc: 0,
        bold: true,
        italic: false,
      },
    };
    onUpdateSettings('text', map[preset]);
  };

  return (
    <div className="h-10 shrink-0 bg-[#1d1f23] border-b border-[#2c3038] px-3 flex items-center gap-3 overflow-x-auto text-xs z-20">
      {/* MASK */}
      {activeTool === 'mask' && (
        <>
          <div className="flex items-center bg-[#15171a] rounded-md p-0.5 border border-[#2e323b] shrink-0">
            <button
              onClick={() => onUpdateSettings('mask', { mode: 'add' })}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                settings.mask.mode === 'add'
                  ? 'bg-[#d99b38] text-[#141518]'
                  : 'text-[#9aa0ab] hover:text-white'
              }`}
            >
              <Plus className="w-3 h-3" /> {t.addLand}
            </button>
            <button
              onClick={() => onUpdateSettings('mask', { mode: 'subtract' })}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                settings.mask.mode === 'subtract'
                  ? 'bg-[#cf4d42] text-white'
                  : 'text-[#9aa0ab] hover:text-white'
              }`}
            >
              <Minus className="w-3 h-3" /> {t.carveSea}
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {(
              [
                ['organic', t.shapeOrganic],
                ['circle', t.shapeCircle],
                ['square', t.shapeSquare],
              ] as const
            ).map(([shape, lbl]) => (
              <button
                key={shape}
                onClick={() => onUpdateSettings('mask', { shape })}
                className={`px-2 py-1 rounded text-[11px] cursor-pointer ${
                  settings.mask.shape === shape
                    ? 'bg-[#2e333d] text-white border border-[#434a58]'
                    : 'text-[#8d94a0] hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="h-4 w-px bg-[#2e323b] shrink-0" />

          <label className="flex items-center gap-2 shrink-0">
            <span className="text-[#8d94a0]">{t.size}</span>
            <input
              type="range"
              min={8}
              max={240}
              value={settings.mask.size}
              onChange={(e) => onUpdateSettings('mask', { size: +e.target.value })}
              className="w-24"
            />
            <span className="font-mono text-[11px] text-[#d5d8de] w-9">
              {settings.mask.size}px
            </span>
          </label>

          {settings.mask.shape === 'organic' && (
            <label className="flex items-center gap-2 shrink-0">
              <span className="text-[#8d94a0]">{t.roughness}</span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={settings.mask.roughness}
                onChange={(e) => onUpdateSettings('mask', { roughness: +e.target.value })}
                className="w-20"
              />
              <span className="font-mono text-[11px] text-[#d5d8de] w-8">
                {Math.round(settings.mask.roughness * 100)}%
              </span>
            </label>
          )}
        </>
      )}

      {/* BRUSH */}
      {activeTool === 'brush' && (
        <>
          <div className="flex items-center bg-[#15171a] rounded-md p-0.5 border border-[#2e323b] shrink-0">
            <button
              onClick={() =>
                onUpdateSettings('brush', { target: 'land', textureId: 'grassland' })
              }
              className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                settings.brush.target === 'land'
                  ? 'bg-[#d99b38] text-[#141518]'
                  : 'text-[#9aa0ab] hover:text-white'
              }`}
            >
              {t.land}
            </button>
            <button
              onClick={() =>
                onUpdateSettings('brush', { target: 'ocean', textureId: 'shallow_sea' })
              }
              className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                settings.brush.target === 'ocean'
                  ? 'bg-[#468ca6] text-white'
                  : 'text-[#9aa0ab] hover:text-white'
              }`}
            >
              {t.ocean}
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {TEXTURE_ASSETS.filter((tx) => tx.target === settings.brush.target).map((tex) => (
              <button
                key={tex.id}
                onClick={() => onUpdateSettings('brush', { textureId: tex.id })}
                title={getTextureLabel(tex, lang)}
                className={`w-6 h-6 rounded border bg-cover bg-center cursor-pointer transition-transform ${
                  settings.brush.textureId === tex.id
                    ? 'border-[#e5a93b] ring-2 ring-[#e5a93b]/40 scale-110'
                    : 'border-[#3a3f4a] hover:border-white/50'
                }`}
                style={{
                  backgroundColor: tex.previewColor,
                  backgroundImage: `url(${tex.src})`,
                }}
              />
            ))}
          </div>

          <div className="h-4 w-px bg-[#2e323b] shrink-0" />

          <label className="flex items-center gap-2 shrink-0">
            <span className="text-[#8d94a0]">{t.size}</span>
            <input
              type="range"
              min={16}
              max={280}
              value={settings.brush.size}
              onChange={(e) => onUpdateSettings('brush', { size: +e.target.value })}
              className="w-20"
            />
            <span className="font-mono text-[11px] text-[#d5d8de] w-9">
              {settings.brush.size}px
            </span>
          </label>

          <label className="flex items-center gap-2 shrink-0">
            <span className="text-[#8d94a0]">{t.softness}</span>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={settings.brush.softness}
              onChange={(e) => onUpdateSettings('brush', { softness: +e.target.value })}
              className="w-16"
            />
          </label>

          <label className="flex items-center gap-2 shrink-0">
            <span className="text-[#8d94a0]">{t.opacity}</span>
            <input
              type="range"
              min={0.08}
              max={1}
              step={0.04}
              value={settings.brush.opacity}
              onChange={(e) => onUpdateSettings('brush', { opacity: +e.target.value })}
              className="w-16"
            />
            <span className="font-mono text-[11px] text-[#d5d8de] w-8">
              {Math.round(settings.brush.opacity * 100)}%
            </span>
          </label>
        </>
      )}

      {/* STAMP */}
      {activeTool === 'stamp' && (
        <>
          <div className="flex items-center gap-2 pr-2 border-r border-[#2e323b] shrink-0">
            {activeStamp && (
              <img
                src={activeStamp.src}
                alt={getStampLabel(activeStamp, lang)}
                className="w-6 h-6 object-contain"
              />
            )}
            <span className="font-medium text-white max-w-[115px] truncate">
              {activeStamp ? getStampLabel(activeStamp, lang) : ''}
            </span>
          </div>

          {/* Inkarnate Placement Mode: Single | Area Brush | Erase */}
          <div className="flex items-center bg-[#15171a] rounded-md p-0.5 border border-[#2e323b] shrink-0">
            <button
              onClick={() => onUpdateSettings('stamp', { placementMode: 'single' })}
              className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer ${
                settings.stamp.placementMode === 'single'
                  ? 'bg-[#2e333d] text-white'
                  : 'text-[#9aa0ab] hover:text-white'
              }`}
            >
              {t.modeSingle}
            </button>
            <button
              onClick={() => onUpdateSettings('stamp', { placementMode: 'area' })}
              title={t.areaTooltip}
              className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium cursor-pointer ${
                settings.stamp.placementMode === 'area'
                  ? 'bg-[#d99b38] text-[#141518]'
                  : 'text-[#9aa0ab] hover:text-white'
              }`}
            >
              <Sparkles className="w-3 h-3" /> {t.modeArea}
            </button>
            <button
              onClick={() => onUpdateSettings('stamp', { placementMode: 'erase' })}
              title={t.eraseTooltip}
              className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium cursor-pointer ${
                settings.stamp.placementMode === 'erase'
                  ? 'bg-[#cf4d42] text-white'
                  : 'text-[#9aa0ab] hover:text-white'
              }`}
            >
              <Eraser className="w-3 h-3" /> {t.modeErase}
            </button>
          </div>

          {(settings.stamp.placementMode === 'area' ||
            settings.stamp.placementMode === 'erase') && (
            <label className="flex items-center gap-1.5 shrink-0">
              <span className="text-[#8d94a0]">{t.areaSize}</span>
              <input
                type="range"
                min={28}
                max={340}
                step={4}
                value={settings.stamp.areaRadius}
                onChange={(e) => onUpdateSettings('stamp', { areaRadius: +e.target.value })}
                className="w-20"
              />
              <span className="font-mono text-[11px] text-[#d5d8de] w-9">
                {settings.stamp.areaRadius}px
              </span>
            </label>
          )}

          {settings.stamp.placementMode === 'area' && (
            <label className="flex items-center gap-1.5 shrink-0">
              <span className="text-[#8d94a0]">{t.density}</span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={settings.stamp.density}
                onChange={(e) => onUpdateSettings('stamp', { density: +e.target.value })}
                className="w-20"
              />
              <span className="font-mono text-[11px] text-[#e5a93b] w-8">
                {Math.round(settings.stamp.density * 100)}%
              </span>
            </label>
          )}

          {settings.stamp.placementMode !== 'erase' && (
            <>
              <label className="flex items-center gap-1.5 shrink-0">
                <span className="text-[#8d94a0]">{t.scale}</span>
                <input
                  type="range"
                  min={0.08}
                  max={1.4}
                  step={0.02}
                  value={settings.stamp.scale}
                  onChange={(e) => onUpdateSettings('stamp', { scale: +e.target.value })}
                  className="w-16"
                />
                <span className="font-mono text-[11px] text-[#d5d8de] w-8">
                  {Math.round(settings.stamp.scale * 100)}%
                </span>
              </label>

              <button
                onClick={() =>
                  onUpdateSettings('stamp', { autoVariant: !settings.stamp.autoVariant })
                }
                title={t.variantTooltip}
                className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] cursor-pointer shrink-0 ${
                  settings.stamp.autoVariant
                    ? 'bg-[#2e333d] border-[#e5a93b] text-[#e5a93b]'
                    : 'bg-[#22252b] border-[#30343e] text-[#b4bac6]'
                }`}
              >
                <Shuffle className="w-3 h-3" /> {t.variant}
              </button>

              {settings.stamp.placementMode === 'single' && (
                <button
                  onClick={() => onUpdateSettings('stamp', { flipX: !settings.stamp.flipX })}
                  title={t.flipTooltip}
                  className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] cursor-pointer shrink-0 ${
                    settings.stamp.flipX
                      ? 'bg-[#2e333d] border-[#e5a93b] text-[#e5a93b]'
                      : 'bg-[#22252b] border-[#30343e] text-[#b4bac6]'
                  }`}
                >
                  <FlipHorizontal2 className="w-3 h-3" /> {t.flip}
                </button>
              )}

              <div className="h-4 w-px bg-[#2e323b] shrink-0" />

              <button
                onClick={() =>
                  onUpdateSettings('stamp', {
                    terrainLock: settings.stamp.terrainLock === 'land' ? 'any' : 'land',
                  })
                }
                title={t.landOnlyStampTooltip}
                className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] cursor-pointer shrink-0 ${
                  settings.stamp.terrainLock === 'land'
                    ? 'bg-[#2f3b26] border-[#78a852] text-[#c7eba8]'
                    : 'bg-[#22252b] border-[#30343e] text-[#b4bac6] hover:text-white'
                }`}
              >
                <Mountain className="w-3 h-3" /> {t.landOnly}
              </button>

              <button
                onClick={() =>
                  onUpdateSettings('stamp', {
                    terrainLock: settings.stamp.terrainLock === 'sea' ? 'any' : 'sea',
                  })
                }
                title={t.seaOnlyStampTooltip}
                className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] cursor-pointer shrink-0 ${
                  settings.stamp.terrainLock === 'sea'
                    ? 'bg-[#1f3642] border-[#5aa6c4] text-[#b8e6f7]'
                    : 'bg-[#22252b] border-[#30343e] text-[#b4bac6] hover:text-white'
                }`}
              >
                <Waves className="w-3 h-3" /> {t.seaOnly}
              </button>
            </>
          )}
        </>
      )}

      {/* PATH */}
      {activeTool === 'path' && (
        <>
          <div className="flex items-center gap-1 shrink-0">
            {(
              [
                ['river', t.pathRiver],
                ['road', t.pathRoad],
                ['sea_route', t.pathSeaRoute],
                ['border', t.pathBorder],
              ] as [PathKind, string][]
            ).map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => applyPathPreset(k)}
                className={`px-2.5 py-1 rounded text-[11px] cursor-pointer ${
                  settings.path.kind === k
                    ? 'bg-[#d99b38] text-[#141518] font-medium'
                    : 'bg-[#22252b] text-[#b4bac6] hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="h-4 w-px bg-[#2e323b] shrink-0" />

          <label className="flex items-center gap-2 shrink-0">
            <span className="text-[#8d94a0]">{t.width}</span>
            <input
              type="range"
              min={1.5}
              max={24}
              step={0.5}
              value={settings.path.width}
              onChange={(e) => onUpdateSettings('path', { width: +e.target.value })}
              className="w-20"
            />
            <span className="font-mono text-[11px] text-[#d5d8de] w-8">
              {settings.path.width}px
            </span>
          </label>

          <input
            type="color"
            value={settings.path.color}
            onChange={(e) => onUpdateSettings('path', { color: e.target.value })}
            className="w-6 h-6 rounded bg-transparent border border-[#3a3f4a] cursor-pointer shrink-0"
            title={t.lineColorTooltip}
          />

          <label className="flex items-center gap-1.5 text-[11px] text-[#b4bac6] cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={settings.path.dashed}
              onChange={(e) => onUpdateSettings('path', { dashed: e.target.checked })}
              className="accent-[#e5a93b]"
            />
            {t.dashed}
          </label>

          <div className="h-4 w-px bg-[#2e323b] shrink-0" />

          <button
            onClick={() =>
              onUpdateSettings('path', {
                terrainLock: settings.path.terrainLock === 'land' ? 'any' : 'land',
              })
            }
            title={t.landOnlyPathTooltip}
            className={`flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer shrink-0 ${
              settings.path.terrainLock === 'land'
                ? 'bg-[#2f3b26] border-[#78a852] text-[#c7eba8]'
                : 'bg-[#22252b] border-[#30343e] text-[#b4bac6] hover:text-white'
            }`}
          >
            <Mountain className="w-3 h-3" /> {t.landOnly}
          </button>

          <button
            onClick={() =>
              onUpdateSettings('path', {
                terrainLock: settings.path.terrainLock === 'sea' ? 'any' : 'sea',
              })
            }
            title={t.seaOnlyPathTooltip}
            className={`flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer shrink-0 ${
              settings.path.terrainLock === 'sea'
                ? 'bg-[#1f3642] border-[#5aa6c4] text-[#b8e6f7]'
                : 'bg-[#22252b] border-[#30343e] text-[#b4bac6] hover:text-white'
            }`}
          >
            <Waves className="w-3 h-3" /> {t.seaOnly}
          </button>
        </>
      )}

      {/* TEXT */}
      {activeTool === 'text' && (
        <>
          <div className="flex items-center gap-1 shrink-0">
            {(
              [
                ['kingdom', t.textKingdom],
                ['region', t.textRegion],
                ['city', t.textCity],
                ['ocean', t.textOcean],
                ['banner', t.textBanner],
              ] as [TextStylePreset, string][]
            ).map(([pr, lbl]) => (
              <button
                key={pr}
                onClick={() => applyTextPreset(pr)}
                className={`px-2 py-1 rounded text-[11px] cursor-pointer ${
                  settings.text.preset === pr
                    ? 'bg-[#d99b38] text-[#141518] font-medium'
                    : 'bg-[#22252b] text-[#b4bac6] hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={settings.text.text}
            onChange={(e) => onUpdateSettings('text', { text: e.target.value })}
            placeholder={t.textPlaceholder}
            className="bg-[#15171a] border border-[#32363f] focus:border-[#e5a93b] rounded px-2.5 py-1 text-xs text-white outline-none w-44 shrink-0"
          />

          <select
            value={settings.text.fontFamily}
            onChange={(e) => onUpdateSettings('text', { fontFamily: e.target.value })}
            className="bg-[#22252b] border border-[#32363f] rounded px-2 py-1 text-[11px] text-[#d5d8de] outline-none shrink-0"
          >
            {MEDIEVAL_FONTS.map((f) => (
              <option key={f.id} value={f.id}>
                {lang === 'en' ? f.labelEn : f.label}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-1.5 shrink-0">
            <span className="text-[#8d94a0]">{t.arc}</span>
            <input
              type="range"
              min={-90}
              max={90}
              step={2}
              value={settings.text.arc}
              onChange={(e) => onUpdateSettings('text', { arc: +e.target.value })}
              className="w-16"
            />
          </label>
        </>
      )}

      {/* SELECT */}
      {activeTool === 'select' && (
        <>
          <span className="text-[#e5a93b] font-medium shrink-0">
            {selection.length > 0 ? t.selectedCount(selection.length) : t.noSelection}
          </span>

          <div className="h-4 w-px bg-[#2e323b] shrink-0" />

          <button
            onClick={onSelectAll}
            className="px-2 py-1 rounded bg-[#22252b] hover:bg-[#2d313b] border border-[#32363f] text-[11px] text-[#d5d8de] cursor-pointer shrink-0"
          >
            {t.selectAll}
          </button>

          {selection.length > 0 && (
            <>
              {selection.some((s) => s.kind === 'stamp') && (
                <button
                  onClick={onSelectSameType}
                  className="px-2 py-1 rounded bg-[#22252b] hover:bg-[#2d313b] border border-[#32363f] text-[11px] text-[#d5d8de] cursor-pointer shrink-0"
                >
                  {t.selectSameType}
                </button>
              )}
              <button
                onClick={onBulkFlip}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#22252b] hover:bg-[#2d313b] border border-[#32363f] text-[11px] text-[#d5d8de] cursor-pointer shrink-0"
              >
                <FlipHorizontal2 className="w-3 h-3" /> {t.flip}
              </button>
              <button
                onClick={onBulkDuplicate}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#22252b] hover:bg-[#2d313b] border border-[#32363f] text-[11px] text-[#d5d8de] cursor-pointer shrink-0"
              >
                <Copy className="w-3 h-3" /> {t.duplicate}
              </button>
              <button
                onClick={onBulkDelete}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#362020] hover:bg-[#492727] border border-[#5c2c2c] text-[11px] text-[#f59c94] cursor-pointer shrink-0"
              >
                <Trash2 className="w-3 h-3" /> {t.deleteSelected(selection.length)}
              </button>
              <button
                onClick={onClearSelection}
                className="px-2 py-1 rounded text-[11px] text-[#8d94a0] hover:text-white cursor-pointer shrink-0"
              >
                {t.clear}
              </button>
            </>
          )}
        </>
      )}

      {/* PAN */}
      {activeTool === 'pan' && <span className="text-[#8d94a0]">{t.panHint}</span>}

      {/* EFFECTS */}
      {activeTool === 'effects' && (
        <>
          <span className="text-[#8d94a0] shrink-0">{t.frameLabel}</span>
          <div className="flex items-center gap-1 shrink-0">
            {FRAME_STYLES.map((f) => (
              <button
                key={f.id}
                onClick={() => onUpdateEffects({ frameStyle: f.id as FrameStyle })}
                className={`px-2 py-1 rounded text-[11px] cursor-pointer ${
                  effects.frameStyle === f.id
                    ? 'bg-[#d99b38] text-[#141518] font-medium'
                    : 'bg-[#22252b] text-[#b4bac6] hover:text-white'
                }`}
              >
                {lang === 'en' ? f.labelEn : f.label}
              </button>
            ))}
          </div>
          <input
            type="color"
            value={effects.frameColor}
            onChange={(e) => onUpdateEffects({ frameColor: e.target.value })}
            title={t.frameColorTooltip}
            className="w-6 h-6 rounded bg-transparent border border-[#3a3f4a] cursor-pointer shrink-0"
          />
        </>
      )}
    </div>
  );
};
