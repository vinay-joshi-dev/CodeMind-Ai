import { create } from 'zustand';
import type { BottomPanelTab, SidebarTab } from '@/types/settings';

export type RightPanelMode = 'assistant' | 'explain' | 'intent' | 'memory' | 'diff';

export interface WorkspaceProblem {
  id: string;
  file: string;
  line?: number;
  column?: number;
  message: string;
  severity: 'error' | 'warning' | 'info';
}

export interface LogLine {
  id: string;
  timestamp: number;
  source: 'terminal' | 'output' | 'ai';
  level: 'info' | 'warn' | 'error' | 'success';
  text: string;
}

interface UIState {
  activeSidebarTab: SidebarTab;
  isSidebarOpen: boolean;
  isRightPanelOpen: boolean;
  rightPanelMode: RightPanelMode;
  isBottomPanelOpen: boolean;
  activeBottomTab: BottomPanelTab;
  isCommandPaletteOpen: boolean;

  problems: WorkspaceProblem[];
  terminalLines: LogLine[];
  outputLines: LogLine[];
  aiLogLines: LogLine[];

  setSidebarTab: (tab: SidebarTab) => void;
  toggleSidebar: (open?: boolean) => void;
  setRightPanelMode: (mode: RightPanelMode) => void;
  toggleRightPanel: (open?: boolean) => void;
  setBottomTab: (tab: BottomPanelTab) => void;
  toggleBottomPanel: (open?: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setProblems: (problems: WorkspaceProblem[]) => void;
  appendLog: (source: LogLine['source'], text: string, level?: LogLine['level']) => void;
  clearLogs: (source: LogLine['source']) => void;
}

function makeLog(source: LogLine['source'], text: string, level: LogLine['level'] = 'info'): LogLine {
  return {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    source,
    level,
    text,
  };
}

export const useUIStore = create<UIState>((set) => ({
  activeSidebarTab: 'explorer',
  isSidebarOpen: true,
  isRightPanelOpen: true,
  rightPanelMode: 'assistant',
  isBottomPanelOpen: true,
  activeBottomTab: 'terminal',
  isCommandPaletteOpen: false,

  problems: [],
  terminalLines: [],
  outputLines: [],
  aiLogLines: [],

  setSidebarTab(tab) {
    set((state) => {
      if (state.activeSidebarTab === tab && state.isSidebarOpen) {
        return { isSidebarOpen: false };
      }
      const nextRightMode =
        tab === 'assistant'
          ? 'assistant'
          : tab === 'intent'
            ? 'intent'
            : tab === 'memory'
              ? 'memory'
              : state.rightPanelMode;
      const shouldOpenRight = tab === 'assistant' || tab === 'intent' || tab === 'memory';
      return {
        activeSidebarTab: tab,
        isSidebarOpen: true,
        ...(shouldOpenRight ? { isRightPanelOpen: true, rightPanelMode: nextRightMode } : {}),
      };
    });
  },

  toggleSidebar(open) {
    set((state) => ({ isSidebarOpen: open ?? !state.isSidebarOpen }));
  },

  setRightPanelMode(rightPanelMode) {
    set({ rightPanelMode, isRightPanelOpen: true });
  },

  toggleRightPanel(open) {
    set((state) => ({ isRightPanelOpen: open ?? !state.isRightPanelOpen }));
  },

  setBottomTab(activeBottomTab) {
    set({ activeBottomTab, isBottomPanelOpen: true });
  },

  toggleBottomPanel(open) {
    set((state) => ({ isBottomPanelOpen: open ?? !state.isBottomPanelOpen }));
  },

  setCommandPaletteOpen(isCommandPaletteOpen) {
    set({ isCommandPaletteOpen });
  },

  setProblems(problems) {
    set({ problems });
  },

  appendLog(source, text, level = 'info') {
    const entry = makeLog(source, text, level);
    set((state) => {
      if (source === 'terminal') {
        return { terminalLines: [...state.terminalLines.slice(-400), entry] };
      }
      if (source === 'output') {
        return { outputLines: [...state.outputLines.slice(-400), entry] };
      }
      return { aiLogLines: [...state.aiLogLines.slice(-400), entry] };
    });
  },

  clearLogs(source) {
    if (source === 'terminal') set({ terminalLines: [] });
    else if (source === 'output') set({ outputLines: [] });
    else set({ aiLogLines: [] });
  },
}));
