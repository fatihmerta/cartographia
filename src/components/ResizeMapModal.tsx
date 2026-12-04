import React, { useEffect, useState } from 'react';
import { Maximize, X } from 'lucide-react';
import { MAP_SIZE_PRESETS } from '../assets/catalog';
import { useI18n } from '../i18n/LanguageContext';

interface ResizeMapModalProps {
  open: boolean;
  onClose: () => void;
  currentWidth: number;
  currentHeight: number;
  onResize: (width: number, height: number, mode: 'extend' | 'scale') => void;
}

export const ResizeMapModal: React.FC<ResizeMapModalProps> = ({
  open,
  onClose,
  currentWidth,
  currentHeight,
  onResize,
}) => {
  const { lang, t } = useI18n();
  const [width, setWidth] = useState(currentWidth);
  const [height, setHeight] = useState(currentHeight);
  const [mode, setMode] = useState<'extend' | 'scale'>('extend');

  useEffect(() => {
    if (open) {
      setWidth(currentWidth);
      setHeight(currentHeight);
    }
  }, [open, currentWidth, currentHeight]);

  if (!open) return null;

  const clampDim = (v: number) => Math.max(512, Math.min(4096, Math.round(v / 16) * 16 || 1024));

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#1d1f23] border border-[#32363f] rounded-xl shadow-2xl overflow-hidden text-[#e8eaed]">
        <div className="px-5 py-3.5 bg-[#181a1e] border-b border-[#2c3038] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Maximize className="w-4 h-4 text-[#e5a93b]" />
            <h2 className="text-sm font-semibold">{t.resizeTitle}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-[#8d94a0] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[#9aa0ab] mb-1">{t.widthPx}</label>
              <input
                type="number"
                min={512}
                max={4096}
                step={64}
                value={width}
                onChange={(e) => setWidth(parseInt(e.target.value, 10) || 1024)}
                className="w-full bg-[#15171a] border border-[#32363f] rounded-md px-3 py-1.5 text-sm font-mono text-white outline-none focus:border-[#e5a93b]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#9aa0ab] mb-1">{t.heightPx}</label>
              <input
                type="number"
                min={512}
                max={4096}
                step={64}
                value={height}
                onChange={(e) => setHeight(parseInt(e.target.value, 10) || 768)}
                className="w-full bg-[#15171a] border border-[#32363f] rounded-md px-3 py-1.5 text-sm font-mono text-white outline-none focus:border-[#e5a93b]"
              />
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
                  className={`p-2 rounded-lg border text-left cursor-pointer ${
                    active
                      ? 'bg-[#2a2d34] border-[#e5a93b] text-white'
                      : 'bg-[#22252b] border-[#30343c] text-[#b4bac6]'
                  }`}
                >
                  <div className="text-xs font-medium">
                    {lang === 'en' ? sp.labelEn : sp.label}
                  </div>
                  <div className="text-[10px] font-mono text-[#8d94a0]">
                    {sp.width}×{sp.height}
                  </div>
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-[#9aa0ab] mb-1.5">
              {t.contentBehavior}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setMode('extend')}
                className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                  mode === 'extend'
                    ? 'bg-[#2a2d34] border-[#e5a93b] text-white'
                    : 'bg-[#22252b] border-[#30343c] text-[#b4bac6]'
                }`}
              >
                <div className="text-xs font-medium">{t.extendCropTitle}</div>
                <div className="text-[10px] text-[#8d94a0] mt-0.5">{t.extendCropDesc}</div>
              </button>
              <button
                onClick={() => setMode('scale')}
                className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                  mode === 'scale'
                    ? 'bg-[#2a2d34] border-[#e5a93b] text-white'
                    : 'bg-[#22252b] border-[#30343c] text-[#b4bac6]'
                }`}
              >
                <div className="text-xs font-medium">{t.scaleAllTitle}</div>
                <div className="text-[10px] text-[#8d94a0] mt-0.5">{t.scaleAllDesc}</div>
              </button>
            </div>
          </div>
        </div>

        <div className="px-5 py-3 bg-[#181a1e] border-t border-[#2c3038] flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md bg-[#252830] text-xs text-[#d5d8de] cursor-pointer"
          >
            {t.cancel}
          </button>
          <button
            onClick={() => {
              onResize(clampDim(width), clampDim(height), mode);
              onClose();
            }}
            className="px-4 py-1.5 rounded-md bg-[#d99b38] hover:bg-[#e5a93b] text-[#141518] text-xs font-semibold cursor-pointer"
          >
            {t.applySizeBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
