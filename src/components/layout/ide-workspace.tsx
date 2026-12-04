'use client';

import * as React from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useProjectStore } from '@/stores/project-store';
import { useEditorStore } from '@/stores/editor-store';
import { useUIStore } from '@/stores/ui-store';
import { useAgentStore } from '@/stores/agent-store';
import { IdeTopNav } from './ide-top-nav';
import { IdeActivityBar } from './ide-activity-bar';
import { CommandPalette } from './command-palette';
import { FileExplorer, ProjectSearchPanel } from '@/components/explorer/file-explorer';
import { HistorySidebarPanel } from './history-sidebar-panel';
import { MonacoWorkspace } from '@/components/editor/monaco-workspace';
import { AgentPanel } from '@/components/assistant/agent-panel';
import { ExplainPanel } from '@/components/assistant/explain-panel';
import { IntentPanel } from '@/components/intent/intent-panel';
import { DecisionMemoryPanel } from '@/components/memory/memory-panel';
import { DiffReviewPanel } from '@/components/diff/diff-review-panel';
import { BottomPanel } from '@/components/terminal/bottom-panel';
import { Button } from '@/components/ui/button';

export function IdeWorkspace() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const requestedProjectId = searchParams.get('projectId');

  const projects = useProjectStore((s) => s.projects);
  const activeProject = useProjectStore((s) => s.activeProject);
  const files = useProjectStore((s) => s.files);
  const loadProjects = useProjectStore((s) => s.loadProjects);
  const openProject = useProjectStore((s) => s.openProject);
  const createProjectFromTemplate = useProjectStore((s) => s.createProjectFromTemplate);

  const openFile = useEditorStore((s) => s.openFile);
  const activeFilePath = useEditorStore((s) => s.activeFilePath);
  const resetEditor = useEditorStore((s) => s.resetEditor);

  const activeSidebarTab = useUIStore((s) => s.activeSidebarTab);
  const isSidebarOpen = useUIStore((s) => s.isSidebarOpen);
  const isRightPanelOpen = useUIStore((s) => s.isRightPanelOpen);
  const rightPanelMode = useUIStore((s) => s.rightPanelMode);
  const setRightPanelMode = useUIStore((s) => s.setRightPanelMode);
  const isBottomPanelOpen = useUIStore((s) => s.isBottomPanelOpen);

  const loadProjectAgentData = useAgentStore((s) => s.loadProjectAgentData);

  const [sidebarWidth, setSidebarWidth] = React.useState(248);
  const [rightWidth, setRightWidth] = React.useState(390);
  const [bottomHeight, setBottomHeight] = React.useState(200);
  const [bootstrapped, setBootstrapped] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    async function init() {
      const list = await loadProjects();
      if (cancelled) return;
      const targetId = requestedProjectId || activeProject?.id || list[0]?.id;
      if (targetId) {
        if (activeProject?.id !== targetId) {
          resetEditor();
          await openProject(targetId);
        }
        await loadProjectAgentData(targetId);
      }
      if (!cancelled) setBootstrapped(true);
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [requestedProjectId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-open the primary entry file when a project loads and no tab is open
  React.useEffect(() => {
    if (!activeFilePath && files.length > 0) {
      const preferred =
        files.find((f) => f.path === 'src/App.tsx') ??
        files.find((f) => f.path === 'src/app/page.tsx') ??
        files.find((f) => f.path === 'src/index.ts') ??
        files[0];
      if (preferred) openFile(preferred.path);
    }
  }, [activeFilePath, files, openFile]);

  function startHorizontalResize(
    side: 'left' | 'right',
    e: React.MouseEvent,
  ) {
    e.preventDefault();
    const startX = e.clientX;
    const startW = side === 'left' ? sidebarWidth : rightWidth;

    const onMove = (ev: MouseEvent) => {
      const delta = ev.clientX - startX;
      if (side === 'left') {
        setSidebarWidth(Math.max(180, Math.min(420, startW + delta)));
      } else {
        setRightWidth(Math.max(280, Math.min(600, startW - delta)));
      }
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  function startVerticalResize(e: React.MouseEvent) {
    e.preventDefault();
    const startY = e.clientY;
    const startH = bottomHeight;
    const onMove = (ev: MouseEvent) => {
      const delta = startY - ev.clientY;
      setBottomHeight(Math.max(120, Math.min(460, startH + delta)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  if (bootstrapped && !activeProject && projects.length === 0) {
    return (
      <div className="flex h-screen flex-col bg-background">
        <IdeTopNav />
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
          <h1 className="text-lg font-semibold text-foreground">Welcome to CodeMind AI IDE</h1>
          <p className="mt-1 max-w-md text-xs text-foreground-muted">
            Create a starter project locally in IndexedDB or open the dashboard to import a ZIP codebase.
          </p>
          <div className="mt-4 flex gap-2">
            <Button
              variant="primary"
              size="md"
              onClick={async () => {
                const proj = await createProjectFromTemplate('My React Workspace', 'react-vite');
                await loadProjectAgentData(proj.id);
              }}
            >
              Create React + Vite Workspace
            </Button>
            <Button variant="secondary" size="md" onClick={() => router.push('/dashboard')}>
              Open Dashboard
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <IdeTopNav />
      <CommandPalette />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <IdeActivityBar />

        {/* Left Sidebar */}
        {isSidebarOpen && (
          <>
            <aside
              style={{ width: sidebarWidth }}
              className="hidden shrink-0 flex-col border-r border-border bg-surface md:flex"
            >
              {activeSidebarTab === 'search' ? (
                <ProjectSearchPanel />
              ) : activeSidebarTab === 'history' ? (
                <HistorySidebarPanel />
              ) : (
                <FileExplorer />
              )}
            </aside>
            <div
              onMouseDown={(e) => startHorizontalResize('left', e)}
              className="hidden w-1 cursor-col-resize bg-transparent transition-colors hover:bg-accent/50 md:block"
              role="separator"
              aria-orientation="vertical"
            />
          </>
        )}

        {/* Center Editor + Bottom Panel */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-0 flex-1">
            <MonacoWorkspace />
          </div>

          {isBottomPanelOpen && (
            <>
              <div
                onMouseDown={startVerticalResize}
                className="h-1 cursor-row-resize border-t border-border bg-transparent transition-colors hover:bg-accent/50"
                role="separator"
                aria-orientation="horizontal"
              />
              <div style={{ height: bottomHeight }} className="shrink-0">
                <BottomPanel />
              </div>
            </>
          )}
        </div>

        {/* Right AI / Intent / Memory / Diff Panel */}
        {isRightPanelOpen && (
          <>
            <div
              onMouseDown={(e) => startHorizontalResize('right', e)}
              className="hidden w-1 cursor-col-resize bg-transparent transition-colors hover:bg-accent/50 lg:block"
              role="separator"
              aria-orientation="vertical"
            />
            <aside
              style={{ width: rightWidth }}
              className="flex shrink-0 flex-col border-l border-border bg-surface"
            >
              <div className="flex h-8 shrink-0 items-center gap-1 border-b border-border px-2">
                {(
                  [
                    ['assistant', 'Agent'],
                    ['explain', 'Explain'],
                    ['intent', 'Intent'],
                    ['memory', 'Memory'],
                    ['diff', 'Diffs'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setRightPanelMode(id)}
                    className={`rounded px-2 py-1 text-2xs font-medium transition-colors ${
                      rightPanelMode === id
                        ? 'bg-accent/15 text-accent'
                        : 'text-foreground-muted hover:text-foreground'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="min-h-0 flex-1">
                {rightPanelMode === 'explain' ? (
                  <ExplainPanel />
                ) : rightPanelMode === 'intent' ? (
                  <IntentPanel />
                ) : rightPanelMode === 'memory' ? (
                  <DecisionMemoryPanel />
                ) : rightPanelMode === 'diff' ? (
                  <DiffReviewPanel />
                ) : (
                  <AgentPanel />
                )}
              </div>
            </aside>
          </>
        )}
      </div>
    </div>
  );
}
