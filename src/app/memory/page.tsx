'use client';

import * as React from 'react';
import { AppShellNav } from '@/components/layout/app-shell-nav';
import { DecisionMemoryPanel } from '@/components/memory/memory-panel';
import { useProjectStore } from '@/stores/project-store';

export default function MemoryPage() {
  const projects = useProjectStore((s) => s.projects);
  const activeProject = useProjectStore((s) => s.activeProject);
  const loadProjects = useProjectStore((s) => s.loadProjects);
  const openProject = useProjectStore((s) => s.openProject);

  React.useEffect(() => {
    void loadProjects().then((list) => {
      if (!activeProject && list[0]) {
        void openProject(list[0].id);
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppShellNav />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-semibold text-foreground">Decision Memory</h1>
            <p className="text-xs text-foreground-muted">
              Persistent project-level architectural decisions retrieved automatically before AI edits.
            </p>
          </div>
          {projects.length > 0 && (
            <select
              value={activeProject?.id ?? ''}
              onChange={(e) => void openProject(e.target.value)}
              className="h-8 rounded border border-border bg-surface px-2.5 text-xs text-foreground"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="min-h-[540px] flex-1 overflow-hidden rounded border border-border bg-surface">
          <DecisionMemoryPanel />
        </div>
      </main>
    </div>
  );
}
