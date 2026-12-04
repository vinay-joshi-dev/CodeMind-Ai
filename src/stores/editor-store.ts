import { create } from 'zustand';
import type { FileChangeProposal } from '@/types/agent';

export interface SelectionRange {
  startLineNumber: number;
  startColumn: number;
  endLineNumber: number;
  endColumn: number;
}

interface EditorState {
  openTabs: string[];
  activeFilePath: string | null;
  unsavedBuffers: Record<string, string>;
  dirtyFiles: Record<string, boolean>;
  selectedCode: string;
  selectionRange: SelectionRange | null;
  cursorLine: number;
  cursorColumn: number;
  activeDiffProposal: FileChangeProposal | null;

  openFile: (path: string) => void;
  closeTab: (path: string) => void;
  setActiveTab: (path: string | null) => void;
  setBufferContent: (path: string, content: string, isDirty: boolean) => void;
  markFileSaved: (path: string) => void;
  setSelection: (code: string, range: SelectionRange | null) => void;
  setCursor: (line: number, column: number) => void;
  openDiffProposal: (proposal: FileChangeProposal | null) => void;
  renameTabPath: (oldPath: string, newPath: string) => void;
  resetEditor: () => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  openTabs: [],
  activeFilePath: null,
  unsavedBuffers: {},
  dirtyFiles: {},
  selectedCode: '',
  selectionRange: null,
  cursorLine: 1,
  cursorColumn: 1,
  activeDiffProposal: null,

  openFile(path: string) {
    const { openTabs } = get();
    const nextTabs = openTabs.includes(path) ? openTabs : [...openTabs, path];
    set({ openTabs: nextTabs, activeFilePath: path, activeDiffProposal: null });
  },

  closeTab(path: string) {
    const { openTabs, activeFilePath, unsavedBuffers, dirtyFiles } = get();
    const idx = openTabs.indexOf(path);
    if (idx === -1) return;

    const nextTabs = openTabs.filter((t) => t !== path);
    let nextActive = activeFilePath;
    if (activeFilePath === path) {
      nextActive = nextTabs[idx] ?? nextTabs[idx - 1] ?? null;
    }

    const nextBuffers = { ...unsavedBuffers };
    delete nextBuffers[path];
    const nextDirty = { ...dirtyFiles };
    delete nextDirty[path];

    set({
      openTabs: nextTabs,
      activeFilePath: nextActive,
      unsavedBuffers: nextBuffers,
      dirtyFiles: nextDirty,
    });
  },

  setActiveTab(path) {
    set({ activeFilePath: path, activeDiffProposal: null });
  },

  setBufferContent(path, content, isDirty) {
    set((state) => ({
      unsavedBuffers: { ...state.unsavedBuffers, [path]: content },
      dirtyFiles: { ...state.dirtyFiles, [path]: isDirty },
    }));
  },

  markFileSaved(path) {
    set((state) => {
      const nextDirty = { ...state.dirtyFiles };
      delete nextDirty[path];
      const nextBuffers = { ...state.unsavedBuffers };
      delete nextBuffers[path];
      return { dirtyFiles: nextDirty, unsavedBuffers: nextBuffers };
    });
  },

  setSelection(selectedCode, selectionRange) {
    set({ selectedCode, selectionRange });
  },

  setCursor(cursorLine, cursorColumn) {
    set({ cursorLine, cursorColumn });
  },

  openDiffProposal(activeDiffProposal) {
    set({ activeDiffProposal });
  },

  renameTabPath(oldPath, newPath) {
    set((state) => {
      const openTabs = state.openTabs.map((t) => (t === oldPath ? newPath : t));
      const activeFilePath = state.activeFilePath === oldPath ? newPath : state.activeFilePath;
      const unsavedBuffers = { ...state.unsavedBuffers };
      if (oldPath in unsavedBuffers) {
        unsavedBuffers[newPath] = unsavedBuffers[oldPath]!;
        delete unsavedBuffers[oldPath];
      }
      const dirtyFiles = { ...state.dirtyFiles };
      if (oldPath in dirtyFiles) {
        dirtyFiles[newPath] = dirtyFiles[oldPath]!;
        delete dirtyFiles[oldPath];
      }
      return { openTabs, activeFilePath, unsavedBuffers, dirtyFiles };
    });
  },

  resetEditor() {
    set({
      openTabs: [],
      activeFilePath: null,
      unsavedBuffers: {},
      dirtyFiles: {},
      selectedCode: '',
      selectionRange: null,
      cursorLine: 1,
      cursorColumn: 1,
      activeDiffProposal: null,
    });
  },
}));
