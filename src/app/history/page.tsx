'use client';

import * as React from 'react';
import { RotateCcw } from 'lucide-react';
import { AppShellNav } from '@/components/layout/app-shell-nav';
import { useProjectStore } from '@/stores/project-store';
import { useAgentStore } from '@/stores/agent-store';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatRelativeTime } from '@/utils/language';

export default function HistoryPage() {
  const projects = useProjectStore((s) => s.projects);
  const activeProject = useProjectStore((s) => s.activeProject);
  const snapshots = useProjectStore((s) => s.snapshots);
  const loadProjects = useProjectStore((s) => s.loadProjects);
  const openProject = useProjectStore((s) => s.openProject);
  const restoreSnapshot = useProjectStore((s) => s.restoreSnapshot);
  const createSnapshot = useProjectStore((s) => s.createSnapshot);

  const tasks = useAgentStore((s) => s.tasks);
  const loadProjectAgentData = useAgentStore((s) => s.loadProjectAgentData);

  React.useEffect(() => {
    void loadProjects().then(async (list) => {
      const targetId = activeProject?.id ?? list[0]?.id;
      if (targetId) {
        if (!activeProject) await openProject(targetId);
        await loadProjectAgentData(targetId);
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="min-h-screen bg-background">
      <AppShellNav />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
          <div>
            <h1 className="text-lg font-semibold text-foreground">Project History</h1>
            <p className="text-xs text-foreground-muted">
              Version snapshots and Agent Mode execution logs.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {projects.length > 0 && (
              <select
                value={activeProject?.id ?? ''}
                onChange={async (e) => {
                  await openProject(e.target.value);
                  await loadProjectAgentData(e.target.value);
                }}
                className="h-8 rounded border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            {activeProject && (
              <Button
                size="sm"
                variant="primary"
                onClick={() => void createSnapshot('Manual snapshot', 'manual')}
              >
                Create Snapshot
              </Button>
            )}
          </div>
        </div>

        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
            Snapshots ({snapshots.length})
          </h2>
          {snapshots.length === 0 ? (
            <div className="rounded border border-border bg-surface p-4 text-xs text-foreground-muted">
              No snapshots recorded for this project yet.
            </div>
          ) : (
            snapshots.map((snap) => (
              <div
                key={snap.id}
                className="flex items-center justify-between rounded border border-border bg-surface p-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-foreground">{snap.label}</span>
                    <Badge variant="muted">{snap.source}</Badge>
                  </div>
                  <div className="mt-1 text-[11px] text-foreground-subtle">
                    {snap.files.length} files · {formatRelativeTime(snap.createdAt)}
                  </div>
                </div>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => void restoreSnapshot(snap.id)}
                >
                  <RotateCcw className="h-3 w-3" /> Restore
                </Button>
              </div>
            ))
          )}
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
            Agent Tasks ({tasks.length})
          </h2>
          {tasks.length === 0 ? (
            <div className="rounded border border-border bg-surface p-4 text-xs text-foreground-muted">
              No Agent tasks recorded yet.
            </div>
          ) : (
            tasks.map((task) => (
              <div
                key={task.id}
                className="rounded border border-border bg-surface p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">{task.prompt}</span>
                  <Badge variant={task.state === 'COMPLETED' ? 'success' : 'muted'}>
                    {task.state}
                  </Badge>
                </div>
                {task.planSummary && (
                  <p className="mt-1 text-foreground-muted">{task.planSummary}</p>
                )}
                <div className="mt-1.5 text-[11px] text-foreground-subtle">
                  {task.proposals.length} file proposal(s) · {task.activities.length} log entries ·{' '}
                  {formatRelativeTime(task.updatedAt)}
                </div>
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
