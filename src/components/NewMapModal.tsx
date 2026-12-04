import React, { useState } from 'react';
import { Dices, Lock, Sparkles, X } from 'lucide-react';
import { MAP_SIZE_PRESETS } from '../assets/catalog';
import { useI18n } from '../i18n/LanguageContext';
import type { WorldGenOptions, WorldPreset } from '../types/map';

interface NewMapModalProps {
  open: boolean;
  onClose: () => void;
  onGenerateWorld: (options: WorldGenOptions) => void;
  onCreateBlank: (
    style: 'fantasy' | 'parchment',
    startWithLand: boolean,
    width: number,
    height: number
  ) => void;
}

export const NewMapModal: React.FC<NewMapModalProps> = ({
  open,
  onClose,
  onGenerateWorld,
  onCreateBlank,
}) => {
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<'procedural' | 'blank'>('procedural');
  const [preset, setPreset] = useState<WorldPreset>('continents');
  const [style, setStyle] = useState<'fantasy' | 'parchment'>('fantasy');
  const [seed, setSeed] = useState<number>(() => Math.floor(Math.random() * 99999));
  const [seaLevel, setSeaLevel] = useState(0.5);
  const [roughness, setRoughness] = useState(0.68);
  const [autoBiomes, setAutoBiomes] = useState(true);
  const [autoStamps, setAutoStamps] = useState(true);
  const [blankLand, setBlankLand] = useState(false);

  const [width, setWidth] = useState(2048);
  const [height, setHeight] = useState(1152);

  if (!open) return null;

  const presets: { id: WorldPreset; label: string; desc: string }[] = [
    { id: 'continents', label: t.presetContinents, desc: t.presetContinentsDesc },
    { id: 'pangea', label: t.presetPangea, desc: t.presetPangeaDesc },
    { id: 'twin_continents', label: t.presetTwin, desc: t.presetTwinDesc },
    { id: 'archipelago', label: t.presetArchipelago, desc: t.presetArchipelagoDesc },
    { id: 'inland_sea', label: t.presetInlandSea, desc: t.presetInlandSeaDesc },
  ];

  const clampDim = (v: number) => Math.max(512, Math.min(4096, Math.round(v / 16) * 16 || 1024));

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#1d1f23] border border-[#32363f] rounded-xl shadow-2xl overflow-hidden text-[#e8eaed]">
        <div className="px-5 py-3.5 bg-[#181a1e] border-b border-[#2c3038] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">{t.newMapTitle}</h2>
            <p className="text-[11px] text-[#8d94a0]">{t.newMapSubtitle}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-[#8d94a0] hover:text-white hover:bg-[#2a2e36] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Map Type Bar */}
        <div className="px-5 py-2.5 flex items-center gap-2 bg-[#1a1c20] border-b border-[#2c3038] text-xs">
          <span className="px-2.5 py-1 rounded-md bg-[#2a2e36] text-[#e5a93b] font-medium border border-[#e5a93b]/40">
            {t.modeWorld}
          </span>
          {[t.modeRegional, t.modeCity, t.modeBattle].map((m) => (
            <span
              key={m}
              className="px-2.5 py-1 rounded-md bg-[#1f2126] text-[#666d7a] flex items-center gap-1"
            >
              <Lock className="w-3 h-3" /> {m}
            </span>
          ))}
        </div>

        <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-1.5 bg-[#15171a] p-1 rounded-lg border border-[#2c3038]">
            <button
              onClick={() => setTab('procedural')}
              className={`py-1.5 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                tab === 'procedural'
                  ? 'bg-[#2a2e36] text-white'
                  : 'text-[#8d94a0] hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#e5a93b]" />
              {t.tabProcedural}
            </button>
            <button
              onClick={() => setTab('blank')}
              className={`py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                tab === 'blank' ? 'bg-[#2a2e36] text-white' : 'text-[#8d94a0] hover:text-white'
              }`}
            >
              {t.tabBlank}
            </button>
          </div>

          {/* Map Dimensions */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-medium uppercase tracking-wider text-[#9aa0ab]">
                {t.mapDimensions}
              </label>
              <div className="flex items-center gap-1.5 text-xs">
                <input
                  type="number"
                  min={512}
                  max={4096}
                  step={64}
                  value={width}
                  onChange={(e) => setWidth(parseInt(e.target.value, 10) || 1024)}
                  className="w-20 bg-[#15171a] border border-[#32363f] rounded px-2 py-1 text-xs font-mono text-white outline-none focus:border-[#e5a93b]"
                />
                <span className="text-[#6c727f]">×</span>
                <input
                  type="number"
                  min={512}
                  max={4096}
                  step={64}
                  value={height}
                  onChange={(e) => setHeight(parseInt(e.target.value, 10) || 768)}
                  className="w-20 bg-[#15171a] border border-[#32363f] rounded px-2 py-1 text-xs font-mono text-white outline-none focus:border-[#e5a93b]"
                />
                <span className="text-[11px] text-[#6c727f]">px</span>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {MAP_SIZE_PRESETS.map((sp) => {
                const active = width === sp.width && height === sp.height;
                return (
                  <button
                    key={sp.label}
                    onClick={() => {
                      setWidth(sp.width);
                      setHeight(sp.height);
                    }}
                    className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2a2d34] border-[#e5a93b] text-white'
                        : 'bg-[#22252b] border-[#30343c] text-[#b4bac6] hover:border-[#454b58]'
                    }`}
                  >
                    <div className="text-xs font-medium flex items-center justify-between">
                      <span>{lang === 'en' ? sp.labelEn : sp.label}</span>
                      <span className="text-[10px] font-mono text-[#8d94a0]">
                        {sp.width}×{sp.height}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#7c8390] mt-0.5">
                      {lang === 'en' ? sp.descEn : sp.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Style */}
          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-[#9aa0ab] mb-1.5">
              {t.mapStyle}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setStyle('fantasy')}
                className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                  style === 'fantasy'
                    ? 'bg-[#2a2d34] border-[#e5a93b] text-white'
                    : 'bg-[#22252b] border-[#30343c] text-[#b4bac6]'
                }`}
              >
                <div className="text-xs font-medium">{t.styleFantasyTitle}</div>
                <div className="text-[10px] text-[#8d94a0] mt-0.5">{t.styleFantasyDesc}</div>
              </button>
              <button
                onClick={() => setStyle('parchment')}
                className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                  style === 'parchment'
                    ? 'bg-[#2a2d34] border-[#e5a93b] text-white'
                    : 'bg-[#22252b] border-[#30343c] text-[#b4bac6]'
                }`}
              >
                <div className="text-xs font-medium">{t.styleParchmentTitle}</div>
                <div className="text-[10px] text-[#8d94a0] mt-0.5">{t.styleParchmentDesc}</div>
              </button>
            </div>
          </div>

          {tab === 'procedural' ? (
            <>
              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-[#9aa0ab] mb-1.5">
                  {t.continentStructure}
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {presets.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setPreset(p.id)}
                      className={`p-2 rounded-lg border text-left cursor-pointer ${
                        preset === p.id
                          ? 'bg-[#2a2d34] border-[#e5a93b] text-white'
                          : 'bg-[#22252b] border-[#30343c] text-[#b4bac6]'
                      }`}
                    >
                      <div className="text-xs font-medium">{p.label}</div>
                      <div className="text-[10px] text-[#7c8390] mt-0.5 leading-tight">
                        {p.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[#b4bac6]">{t.seaLevel}</span>
                    <span className="font-mono text-[#e5a93b]">
                      {Math.round(seaLevel * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.36}
                    max={0.62}
                    step={0.01}
                    value={seaLevel}
                    onChange={(e) => setSeaLevel(parseFloat(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[#b4bac6]">{t.coastRoughness}</span>
                    <span className="font-mono text-[#e5a93b]">
                      {Math.round(roughness * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={1}
                    step={0.05}
                    value={roughness}
                    onChange={(e) => setRoughness(parseFloat(e.target.value))}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-4 text-xs text-[#d5d8de]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoBiomes}
                      onChange={(e) => setAutoBiomes(e.target.checked)}
                      className="accent-[#e5a93b]"
                    />
                    {t.autoBiomes}
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoStamps}
                      onChange={(e) => setAutoStamps(e.target.checked)}
                      className="accent-[#e5a93b]"
                    />
                    {t.autoStamps}
                  </label>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-[#8d94a0]">{t.seedLabel}</span>
                  <input
                    type="number"
                    value={seed}
                    onChange={(e) => setSeed(parseInt(e.target.value, 10) || 1)}
                    className="w-20 bg-[#15171a] border border-[#32363f] rounded px-2 py-1 text-xs font-mono text-white outline-none"
                  />
                  <button
                    onClick={() => setSeed(Math.floor(Math.random() * 99999))}
                    title={t.randomSeedTooltip}
                    className="p-1.5 rounded bg-[#252830] hover:bg-[#303540] border border-[#383d47] text-[#e5a93b] cursor-pointer"
                  >
                    <Dices className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <label className="flex items-center justify-between p-3 rounded-lg bg-[#22252b] border border-[#30343c] cursor-pointer">
              <div>
                <div className="text-xs font-medium text-white">{t.blankFillTitle}</div>
                <div className="text-[11px] text-[#8d94a0]">{t.blankFillDesc}</div>
              </div>
              <input
                type="checkbox"
                checked={blankLand}
                onChange={(e) => setBlankLand(e.target.checked)}
                className="accent-[#e5a93b] w-4 h-4"
              />
            </label>
          )}
        </div>

        <div className="px-5 py-3 bg-[#181a1e] border-t border-[#2c3038] flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md bg-[#252830] hover:bg-[#303540] text-xs text-[#d5d8de] cursor-pointer"
          >
            {t.cancel}
          </button>
          <button
            onClick={() => {
              const w = clampDim(width);
              const h = clampDim(height);
              if (tab === 'procedural') {
                onGenerateWorld({
                  preset,
                  seed,
                  seaLevel,
                  roughness,
                  autoBiomes,
                  autoStamps,
                  style,
                  width: w,
                  height: h,
                });
              } else {
                onCreateBlank(style, blankLand, w, h);
              }
              onClose();
            }}
            className="px-4 py-1.5 rounded-md bg-[#d99b38] hover:bg-[#e5a93b] text-[#141518] text-xs font-semibold cursor-pointer"
          >
            {tab === 'procedural' ? t.generateWorldBtn : t.openBlankBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
