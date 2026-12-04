import React from 'react';
import {
  Compass,
  Download,
  FolderOpen,
  Maximize,
  Maximize2,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Redo2,
  Save,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';
import type { MapMeta } from '../types/map';

interface TopBarProps {
  meta: MapMeta;
  onChangeTitle: (title: string) => void;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenGenerator: () => void;
  onOpenResize: () => void;
  onSaveProject: () => void;
  onLoadProject: (file: File) => void;
  onOpenExport: () => void;
  rightPanelOpen: boolean;
  onToggleRightPanel: () => void;
  autosaveLabel: string;
}

export const TopBar: React.FC<TopBarProps> = ({
  meta,
  onChangeTitle,
  zoom,
  onZoomIn,
  onZoomOut,
  onFitView,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenGenerator,
  onOpenResize,
  onSaveProject,
  onLoadProject,
  onOpenExport,
  rightPanelOpen,
  onToggleRightPanel,
  autosaveLabel,
}) => {
  const { lang, setLang, t } = useI18n();
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  return (
    <header className="h-11 shrink-0 bg-[#181a1e] border-b border-[#2c3038] px-3 flex items-center justify-between gap-2 z-30">
      {/* Left: Mark + Title + Map Size */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-md bg-[#252830] border border-[#363b46] flex items-center justify-center text-[#e5a93b]">
            <Compass className="w-4 h-4" />
          </div>
          <span className="text-xs font-semibold tracking-wide text-[#e8eaed] hidden sm:inline">
            Cartographia
          </span>
        </div>

        <div className="h-4 w-px bg-[#2e323b] mx-0.5 shrink-0" />

        <input
          type="text"
          value={meta.title}
          onChange={(e) => onChangeTitle(e.target.value)}
          aria-label={t.mapTitleAria}
          className="bg-transparent hover:bg-[#22252b] focus:bg-[#22252b] border border-transparent focus:border-[#3e4452] rounded px-2 py-1 text-xs font-medium text-[#e8eaed] outline-none w-24 sm:w-36 md:w-44 min-w-0 truncate transition-colors"
          placeholder={t.mapTitlePlaceholder}
        />

        <button
          onClick={onOpenResize}
          title={t.resizeMapTooltip}
          className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded bg-[#22252b] hover:bg-[#2b2f38] border border-[#30343e] text-[11px] font-mono text-[#b4bac6] hover:text-white transition-colors cursor-pointer shrink-0"
        >
          <Maximize className="w-3 h-3 text-[#8d94a0]" />
          {meta.width}×{meta.height}
        </button>

        <span className="hidden xl:inline text-[11px] text-[#6e7582] truncate">
          {autosaveLabel}
        </span>
      </div>

      {/* Center: Undo/Redo + Zoom */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex items-center bg-[#22252b] rounded-md border border-[#30343e] p-0.5">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            title={t.undoTooltip}
            className="p-1 rounded hover:bg-[#2e333d] disabled:opacity-30 disabled:pointer-events-none text-[#d5d8de] cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            title={t.redoTooltip}
            className="p-1 rounded hover:bg-[#2e333d] disabled:opacity-30 disabled:pointer-events-none text-[#d5d8de] cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center bg-[#22252b] rounded-md border border-[#30343e] p-0.5">
          <button
            onClick={onZoomOut}
            title={t.zoomOutTooltip}
            className="p-1 rounded hover:bg-[#2e333d] text-[#d5d8de] cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono text-[#b4bac6] w-10 text-center tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={onZoomIn}
            title={t.zoomInTooltip}
            className="p-1 rounded hover:bg-[#2e333d] text-[#d5d8de] cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onFitView}
            title={t.fitViewTooltip}
            className="p-1 rounded hover:bg-[#2e333d] text-[#b4bac6] hover:text-white cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Right: Language Switcher + Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* TR | EN Language Switcher */}
        <div
          className="flex items-center bg-[#22252b] rounded-md border border-[#30343e] p-0.5 text-[10px] font-semibold"
          role="group"
          aria-label="Language"
        >
          <button
            onClick={() => setLang('tr')}
            className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
              lang === 'tr'
                ? 'bg-[#d99b38] text-[#141518]'
                : 'text-[#8d94a0] hover:text-white'
            }`}
          >
            TR
          </button>
          <button
            onClick={() => setLang('en')}
            className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
              lang === 'en'
                ? 'bg-[#d99b38] text-[#141518]'
                : 'text-[#8d94a0] hover:text-white'
            }`}
          >
            EN
          </button>
        </div>

        <button
          onClick={onOpenGenerator}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#252830] hover:bg-[#2f343f] border border-[#343944] text-[#e8eaed] text-xs font-medium cursor-pointer"
          title={t.newBtnTooltip}
        >
          <Plus className="w-3.5 h-3.5 text-[#e5a93b]" />
          <span className="hidden md:inline">{t.newBtn}</span>
        </button>

        <button
          onClick={onSaveProject}
          title={t.saveTooltip}
          className="p-1.5 rounded-md bg-[#22252b] hover:bg-[#2c3039] border border-[#30343e] text-[#b4bac6] hover:text-white cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => fileInputRef.current?.click()}
          title={t.loadTooltip}
          className="p-1.5 rounded-md bg-[#22252b] hover:bg-[#2c3039] border border-[#30343e] text-[#b4bac6] hover:text-white cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.harita.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onLoadProject(f);
            e.target.value = '';
          }}
        />

        <button
          onClick={onOpenExport}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#d99b38] hover:bg-[#e5a93b] text-[#141518] text-xs font-semibold transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t.exportBtn}</span>
        </button>

        <button
          onClick={onToggleRightPanel}
          title={rightPanelOpen ? t.hideRightPanel : t.showRightPanel}
          className="p-1.5 rounded-md bg-[#22252b] hover:bg-[#2c3039] border border-[#30343e] text-[#b4bac6] hover:text-white cursor-pointer"
        >
          {rightPanelOpen ? (
            <PanelRightClose className="w-3.5 h-3.5" />
          ) : (
            <PanelRightOpen className="w-3.5 h-3.5" />
          )}
        </button>
      </div>
    </header>
  );
};
