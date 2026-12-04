import React from 'react';
import {
  Hand,
  Mountain,
  MousePointer2,
  Paintbrush,
  Route,
  SlidersHorizontal,
  Stamp,
  Type,
} from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';
import type { ToolType } from '../types/map';

interface ToolDockProps {
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
}

export const ToolDock: React.FC<ToolDockProps> = ({ activeTool, onSelectTool }) => {
  const { t } = useI18n();

  const tools: {
    id: ToolType;
    label: string;
    shortcut: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'select', label: t.toolSelect, shortcut: 'V', icon: MousePointer2 },
    { id: 'mask', label: t.toolMask, shortcut: 'M', icon: Mountain },
    { id: 'brush', label: t.toolBrush, shortcut: 'B', icon: Paintbrush },
    { id: 'stamp', label: t.toolStamp, shortcut: 'S', icon: Stamp },
    { id: 'path', label: t.toolPath, shortcut: 'P', icon: Route },
    { id: 'text', label: t.toolText, shortcut: 'T', icon: Type },
    { id: 'effects', label: t.toolEffects, shortcut: 'E', icon: SlidersHorizontal },
    { id: 'pan', label: t.toolPan, shortcut: 'H', icon: Hand },
  ];

  return (
    <aside className="w-[54px] shrink-0 bg-[#181a1e] border-r border-[#2c3038] flex flex-col items-center py-2 gap-1 z-20">
      {tools.map((tool) => {
        const Icon = tool.icon;
        const isActive = activeTool === tool.id;
        return (
          <button
            key={tool.id}
            onClick={() => onSelectTool(tool.id)}
            title={`${tool.label} (${tool.shortcut})`}
            className={`w-10 py-2 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors relative cursor-pointer ${
              isActive
                ? 'bg-[#2a2e36] text-[#e5a93b]'
                : 'text-[#8d94a0] hover:text-[#e8eaed] hover:bg-[#22252b]'
            }`}
          >
            {isActive && (
              <span className="absolute -left-[7px] top-2 bottom-2 w-[3px] rounded-r bg-[#e5a93b]" />
            )}
            <Icon className="w-4 h-4" />
            <span className="text-[9px] font-medium leading-none">{tool.label}</span>
          </button>
        );
      })}
    </aside>
  );
};
