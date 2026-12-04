'use client';

import * as React from 'react';
import Editor, { type Monaco, type OnMount } from '@monaco-editor/react';
import { Save, Sparkles, X } from 'lucide-react';
import { useProjectStore } from '@/stores/project-store';
import { useEditorStore } from '@/stores/editor-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useUIStore } from '@/stores/ui-store';
import { useAgentStore } from '@/stores/agent-store';
import { Button } from '@/components/ui/button';
import { MonacoDiffViewer } from '@/components/diff/monaco-diff-viewer';
import { cn } from '@/utils/cn';

export function MonacoWorkspace() {
  const files = useProjectStore((s) => s.files);
  const upsertFile = useProjectStore((s) => s.upsertFile);
  const setSaveStatus = useProjectStore((s) => s.setSaveStatus);

  const openTabs = useEditorStore((s) => s.openTabs);
  const activeFilePath = useEditorStore((s) => s.activeFilePath);
  const unsavedBuffers = useEditorStore((s) => s.unsavedBuffers);
  const dirtyFiles = useEditorStore((s) => s.dirtyFiles);
  const selectedCode = useEditorStore((s) => s.selectedCode);
  const activeDiffProposal = useEditorStore((s) => s.activeDiffProposal);
  const setActiveTab = useEditorStore((s) => s.setActiveTab);
  const closeTab = useEditorStore((s) => s.closeTab);
  const setBufferContent = useEditorStore((s) => s.setBufferContent);
  const markFileSaved = useEditorStore((s) => s.markFileSaved);
  const setSelection = useEditorStore((s) => s.setSelection);
  const setCursor = useEditorStore((s) => s.setCursor);
  const openDiffProposal = useEditorStore((s) => s.openDiffProposal);

  const editorPrefs = useSettingsStore((s) => s.settings.editor);
  const setRightPanelMode = useUIStore((s) => s.setRightPanelMode);
  const setProposalStatus = useAgentStore((s) => s.setProposalStatus);

  const monacoRef = React.useRef<Monaco | null>(null);
  const activeFile = files.find((f) => f.path === activeFilePath) ?? null;
  const activeValue = activeFile
    ? unsavedBuffers[activeFile.path] ?? activeFile.content
    : '';

  const saveCurrentFile = React.useCallback(async () => {
    if (!activeFilePath) return;
    const latestFiles = useProjectStore.getState().files;
    const target = latestFiles.find((f) => f.path === activeFilePath);
    if (!target) return;
    const content = useEditorStore.getState().unsavedBuffers[activeFilePath] ?? target.content;
    await upsertFile(activeFilePath, content);
    markFileSaved(activeFilePath);
  }, [activeFilePath, markFileSaved, upsertFile]);

  React.useEffect(() => {
    if (!editorPrefs.autoSave || !activeFilePath || !dirtyFiles[activeFilePath]) return;
    const timer = window.setTimeout(() => {
      void saveCurrentFile();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [activeFilePath, activeValue, dirtyFiles, editorPrefs.autoSave, saveCurrentFile]);

  const syncMonacoExtraLibs = React.useCallback(
    (monaco: Monaco, projectFiles: typeof files) => {
      const reactShim = `
declare namespace JSX {
  interface IntrinsicElements {
    [elemName: string]: any;
  }
}
declare module 'react' {
  export function useState<T>(initial: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void];
  export function useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useCallback<T extends (...args: never[]) => unknown>(fn: T, deps: readonly unknown[]): T;
  export function useMemo<T>(factory: () => T, deps: readonly unknown[]): T;
  export function useRef<T>(initial: T): { current: T };
  export const StrictMode: unknown;
  export type ReactNode = any;
  export type FormEvent<T = Element> = { preventDefault(): void; target: T };
}
declare module 'react/jsx-runtime' {
  export const jsx: any;
  export const jsxs: any;
  export const Fragment: any;
}
declare module 'react-dom/client' {
  export function createRoot(container: Element | DocumentFragment): { render(node: unknown): void };
}
`;
      const extraLibs = [
        { content: reactShim, filePath: 'file:///node_modules/@types/react/index.d.ts' },
        ...projectFiles
          .filter((f) => /\.(ts|tsx|js|jsx|mts|cts)$/.test(f.path) && f.path !== activeFilePath)
          .map((f) => ({
            content: f.content,
            filePath: `file:///${f.path}`,
          })),
      ];
      monaco.languages.typescript.typescriptDefaults.setExtraLibs(extraLibs);
      monaco.languages.typescript.javascriptDefaults.setExtraLibs(extraLibs);
    },
    [activeFilePath],
  );

  React.useEffect(() => {
    if (monacoRef.current) {
      syncMonacoExtraLibs(monacoRef.current, files);
    }
  }, [files, syncMonacoExtraLibs]);

  const handleEditorMount: OnMount = (editor, monaco) => {
    monacoRef.current = monaco;

    const compilerOptions = {
      target: monaco.languages.typescript.ScriptTarget.ESNext,
      module: monaco.languages.typescript.ModuleKind.ESNext,
      moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
      jsx: monaco.languages.typescript.JsxEmit.ReactJSX,
      allowJs: true,
      allowNonTsExtensions: true,
      allowSyntheticDefaultImports: true,
      esModuleInterop: true,
      isolatedModules: true,
      noEmit: true,
      strict: true,
    };
    monaco.languages.typescript.typescriptDefaults.setCompilerOptions(compilerOptions);
    monaco.languages.typescript.javascriptDefaults.setCompilerOptions(compilerOptions);
    monaco.languages.typescript.typescriptDefaults.setEagerModelSync(true);
    monaco.languages.typescript.javascriptDefaults.setEagerModelSync(true);
    syncMonacoExtraLibs(monaco, useProjectStore.getState().files);

    monaco.editor.defineTheme('codemind-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [],
      colors: {
        'editor.background': '#0d1017',
        'editor.lineHighlightBackground': '#131722',
        'editorLineNumber.foreground': '#475569',
        'editorLineNumber.activeForeground': '#94a3b8',
        'editorGutter.background': '#0d1017',
      },
    });
    monaco.editor.setTheme('codemind-dark');

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      void saveCurrentFile();
    });

    editor.onDidChangeCursorSelection(() => {
      const model = editor.getModel();
      const sel = editor.getSelection();
      if (!model || !sel) return;
      const text = model.getValueInRange(sel);
      setSelection(text, {
        startLineNumber: sel.startLineNumber,
        startColumn: sel.startColumn,
        endLineNumber: sel.endLineNumber,
        endColumn: sel.endColumn,
      });
    });

    editor.onDidChangeCursorPosition((e) => {
      setCursor(e.position.lineNumber, e.position.column);
    });
  };

  if (activeDiffProposal) {
    return (
      <MonacoDiffViewer
        proposal={activeDiffProposal}
        onAccept={async (id) => {
          await setProposalStatus(id, 'accepted');
          openDiffProposal({ ...activeDiffProposal, status: 'accepted' });
        }}
        onReject={async (id) => {
          await setProposalStatus(id, 'rejected');
          openDiffProposal({ ...activeDiffProposal, status: 'rejected' });
        }}
        onClose={() => openDiffProposal(null)}
      />
    );
  }

  return (
    <div className="flex h-full flex-col bg-background">
      {/* File Tabs */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-border bg-surface">
        <div className="flex h-full items-center overflow-x-auto">
          {openTabs.map((tabPath) => {
            const isActive = tabPath === activeFilePath;
            const isDirty = Boolean(dirtyFiles[tabPath]);
            const fileName = tabPath.split('/').pop() ?? tabPath;

            return (
              <div
                key={tabPath}
                className={cn(
                  'group flex h-full cursor-pointer items-center gap-2 border-r border-border px-3 text-xs',
                  isActive
                    ? 'border-t-2 border-t-accent bg-background text-foreground'
                    : 'bg-surface text-foreground-muted hover:bg-surface-hover',
                )}
                onClick={() => setActiveTab(tabPath)}
                title={tabPath}
              >
                <span className="font-mono text-[11px]">{fileName}</span>
                {isDirty && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-status-warning"
                    title="Unsaved changes"
                  />
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tabPath);
                  }}
                  className="rounded p-0.5 text-foreground-subtle opacity-60 hover:bg-surface-active hover:text-foreground group-hover:opacity-100"
                  aria-label={`Close ${fileName}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>

        {activeFile && (
          <div className="flex shrink-0 items-center gap-1.5 px-2">
            {selectedCode.trim().length > 0 && (
              <Button
                variant="primary"
                size="xs"
                onClick={() => setRightPanelMode('explain')}
                title="Explain selected code"
              >
                <Sparkles className="h-3 w-3" /> Explain Selection
              </Button>
            )}
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setRightPanelMode('explain')}
              title="Explain current file"
            >
              Explain File
            </Button>
            {dirtyFiles[activeFile.path] && (
              <Button
                variant="secondary"
                size="xs"
                onClick={() => void saveCurrentFile()}
              >
                <Save className="h-3 w-3" /> Save
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Editor Area */}
      <div className="min-h-0 flex-1">
        {!activeFile ? (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center">
            <p className="text-sm font-medium text-foreground">No file open</p>
            <p className="mt-1 max-w-md text-xs text-foreground-muted">
              Select a file from the Explorer, press <kbd className="rounded border border-border px-1">⌘K</kbd> to jump to any file, or ask Agent Mode to scaffold new modules.
            </p>
          </div>
        ) : (
          <Editor
            height="100%"
            path={activeFile.path}
            language={activeFile.language}
            value={activeValue}
            theme="codemind-dark"
            onMount={handleEditorMount}
            onChange={(value) => {
              const next = value ?? '';
              const isDirty = next !== activeFile.content;
              setBufferContent(activeFile.path, next, isDirty);
              setSaveStatus(isDirty ? 'unsaved' : 'saved');
            }}
            options={{
              fontSize: editorPrefs.fontSize,
              tabSize: editorPrefs.tabSize,
              minimap: { enabled: editorPrefs.minimap },
              wordWrap: editorPrefs.wordWrap,
              lineNumbers: editorPrefs.lineNumbers,
              folding: true,
              automaticLayout: true,
              scrollBeyondLastLine: false,
              padding: { top: 10 },
              fontFamily: 'var(--font-jetbrains-mono), monospace',
            }}
          />
        )}
      </div>
    </div>
  );
}
