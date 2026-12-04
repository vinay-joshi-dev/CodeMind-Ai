'use client';

import * as React from 'react';
import { Check, CheckCheck, FileDiff, X } from 'lucide-react';
import { useAgentStore } from '@/stores/agent-store';
import { useEditorStore } from '@/stores/editor-store';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export function DiffReviewPanel() {
  const activeTask = useAgentStore((s) => s.activeTask);
  const setProposalStatus = useAgentStore((s) => s.setProposalStatus);
  const acceptAllProposals = useAgentStore((s) => s.acceptAllProposals);
  const rejectAllProposals = useAgentStore((s) => s.rejectAllProposals);
  const applyApprovedChanges = useAgentStore((s) => s.applyApprovedChanges);
  const openDiffProposal = useEditorStore((s) => s.openDiffProposal);

  const [error, setError] = React.useState<string | null>(null);

  if (!activeTask || activeTask.proposals.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-4 text-center text-xs text-foreground-muted">
        <FileDiff className="mb-2 h-6 w-6 text-foreground-subtle" />
        <p className="font-medium text-foreground">No pending diffs</p>
        <p className="mt-1 text-[11px]">
          Run Agent Mode to generate file proposals and review side-by-side diffs in Monaco.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <span className="text-xs font-semibold text-foreground">
          Diff Review ({activeTask.proposals.length})
        </span>
        <div className="flex gap-1">
          <Button size="xs" variant="success" onClick={() => void acceptAllProposals()}>
            <CheckCheck className="h-3 w-3" /> All
          </Button>
          <Button size="xs" variant="danger" onClick={() => void rejectAllProposals()}>
            <X className="h-3 w-3" /> Reject
          </Button>
        </div>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
        {activeTask.proposals.map((prop) => (
          <div key={prop.id} className="rounded border border-border bg-background p-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => openDiffProposal(prop)}
                className="truncate font-mono text-[11px] font-medium text-accent hover:underline"
              >
                {prop.path}
              </button>
              <Badge
                variant={
                  prop.status === 'accepted'
                    ? 'success'
                    : prop.status === 'rejected'
                      ? 'error'
                      : 'warning'
                }
              >
                {prop.status}
              </Badge>
            </div>
            <p className="mt-1 text-[11px] text-foreground-muted">{prop.reason}</p>
            <div className="mt-2 flex items-center justify-between">
              <span className="font-mono text-2xs">
                <span className="text-emerald-400">+{prop.additions}</span>{' '}
                <span className="text-red-400">-{prop.deletions}</span>
              </span>
              <div className="flex gap-1">
                <Button size="xs" variant="ghost" onClick={() => openDiffProposal(prop)}>
                  Inspect Diff
                </Button>
                <Button
                  size="xs"
                  variant="success"
                  onClick={() => void setProposalStatus(prop.id, 'accepted')}
                >
                  <Check className="h-3 w-3" />
                </Button>
                <Button
                  size="xs"
                  variant="danger"
                  onClick={() => void setProposalStatus(prop.id, 'rejected')}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            </div>
          </div>
        ))}

        {error && (
          <div className="rounded border border-status-error/40 bg-status-error/10 p-2 text-[11px] text-red-300">
            {error}
          </div>
        )}
      </div>

      {activeTask.state === 'WAITING_FOR_APPROVAL' && (
        <div className="border-t border-border p-2.5">
          <Button
            variant="primary"
            size="sm"
            className="w-full"
            onClick={async () => {
              setError(null);
              try {
                await applyApprovedChanges();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to apply changes');
              }
            }}
          >
            Apply Approved Changes
          </Button>
        </div>
      )}
    </div>
  );
}
