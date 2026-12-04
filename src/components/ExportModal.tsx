import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  mapWidth: number;
  mapHeight: number;
  onExport: (format: 'png' | 'jpeg', scale: 1 | 2) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  mapWidth,
  mapHeight,
  onExport,
}) => {
  const { t } = useI18n();
  const [format, setFormat] = useState<'png' | 'jpeg'>('png');
  const [scale, setScale] = useState<1 | 2>(1);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#1d1f23] border border-[#32363f] rounded-xl shadow-2xl overflow-hidden text-[#e8eaed]">
        <div className="px-5 py-3.5 bg-[#181a1e] border-b border-[#2c3038] flex items-center justify-between">
          <h2 className="text-sm font-semibold">{t.exportTitle}</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-[#8d94a0] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-[#9aa0ab] mb-1.5">
              {t.fileFormat}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setFormat('png')}
                className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                  format === 'png'
                    ? 'bg-[#2a2d34] border-[#e5a93b] text-white'
                    : 'bg-[#22252b] border-[#30343c] text-[#b4bac6]'
                }`}
              >
                <div className="text-xs font-medium">{t.pngTitle}</div>
                <div className="text-[10px] text-[#8d94a0] mt-0.5">{t.pngDesc}</div>
              </button>
              <button
                onClick={() => setFormat('jpeg')}
                className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                  format === 'jpeg'
                    ? 'bg-[#2a2d34] border-[#e5a93b] text-white'
                    : 'bg-[#22252b] border-[#30343c] text-[#b4bac6]'
                }`}
              >
                <div className="text-xs font-medium">{t.jpgTitle}</div>
                <div className="text-[10px] text-[#8d94a0] mt-0.5">{t.jpgDesc}</div>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-[#9aa0ab] mb-1.5">
              {t.resolution}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setScale(1)}
                className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                  scale === 1
                    ? 'bg-[#2a2d34] border-[#e5a93b] text-white'
                    : 'bg-[#22252b] border-[#30343c] text-[#b4bac6]'
                }`}
              >
                <div className="text-xs font-medium">{t.res1xTitle}</div>
                <div className="text-[10px] font-mono text-[#8d94a0] mt-0.5">
                  {mapWidth} × {mapHeight} px
                </div>
              </button>
              <button
                onClick={() => setScale(2)}
                className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                  scale === 2
                    ? 'bg-[#2a2d34] border-[#e5a93b] text-white'
                    : 'bg-[#22252b] border-[#30343c] text-[#b4bac6]'
                }`}
              >
                <div className="text-xs font-medium">{t.res2xTitle}</div>
                <div className="text-[10px] font-mono text-[#8d94a0] mt-0.5">
                  {mapWidth * 2} × {mapHeight * 2} px
                </div>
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
              onExport(format, scale);
              onClose();
            }}
            className="px-4 py-1.5 rounded-md bg-[#d99b38] hover:bg-[#e5a93b] text-[#141518] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {t.downloadImageBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
