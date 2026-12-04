'use client';

import * as React from 'react';
import { History, RotateCcw } from 'lucide-react';
import { useProjectStore } from '@/stores/project-store';
import { useAgentStore } from '@/stores/agent-store';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatRelativeTime } from '@/utils/language';

export function HistorySidebarPanel() {
  const activeProject = useProjectStore((s) => s.activeProject);
  const snapshots = useProjectStore((s) => s.snapshots);
  const createSnapshot = useProjectStore((s) => s.createSnapshot);
  const restoreSnapshot = useProjectStore((s) => s.restoreSnapshot);
  const tasks = useAgentStore((s) => s.tasks);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <span className="text-2xs font-semibold uppercase tracking-wider text-foreground-muted">
          Project History
        </span>
        {activeProject && (
          <Button
            size="xs"
            variant="secondary"
            onClick={() => void createSnapshot('Manual checkpoint', 'manual')}
          >
            Checkpoint
          </Button>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-2.5 text-xs">
        <div>
          <div className="mb-1.5 text-2xs font-semibold uppercase text-foreground-subtle">
            Snapshots ({snapshots.length})
          </div>
          {snapshots.length === 0 ? (
            <p className="text-[11px] text-foreground-subtle">
              Snapshots are created automatically before Agent edits or manually via Checkpoint.
            </p>
          ) : (
            <div className="space-y-1.5">
              {snapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="rounded border border-border bg-background p-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-foreground">{snap.label}</span>
                    <Badge variant="muted">{snap.source}</Badge>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-foreground-subtle">
                    <span>
                      {snap.files.length} files · {formatRelativeTime(snap.createdAt)}
                    </span>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => void restoreSnapshot(snap.id)}
                    >
                      <RotateCcw className="h-3 w-3" /> Restore
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="mb-1.5 text-2xs font-semibold uppercase text-foreground-subtle">
            Agent Tasks ({tasks.length})
          </div>
          {tasks.length === 0 ? (
            <p className="text-[11px] text-foreground-subtle">No Agent tasks run yet.</p>
          ) : (
            <div className="space-y-1.5">
              {tasks.map((task) => (
                <div key={task.id} className="rounded border border-border bg-background p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 truncate font-medium text-foreground">
                      <History className="h-3 w-3 shrink-0 text-accent" />
                      {task.prompt.slice(0, 42)}
                    </span>
                    <Badge variant={task.state === 'COMPLETED' ? 'success' : 'muted'}>
                      {task.state}
                    </Badge>
                  </div>
                  <div className="mt-1 text-[11px] text-foreground-subtle">
                    {task.proposals.length} proposal(s) · {formatRelativeTime(task.updatedAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
