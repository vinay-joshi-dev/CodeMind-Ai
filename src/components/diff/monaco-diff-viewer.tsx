'use client';

import * as React from 'react';
import { DiffEditor } from '@monaco-editor/react';
import { Check, X } from 'lucide-react';
import type { FileChangeProposal } from '@/types/agent';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface MonacoDiffViewerProps {
  proposal: FileChangeProposal;
  onAccept: (id: string) => void;
  onReject: (id: string) => void;
  onClose: () => void;
}

export function MonacoDiffViewer({
  proposal,
  onAccept,
  onReject,
  onClose,
}: MonacoDiffViewerProps) {
  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex items-center justify-between border-b border-border bg-surface px-3 py-1.5">
        <div className="flex items-center gap-2 overflow-hidden">
          <Badge variant="accent">{proposal.action.toUpperCase()}</Badge>
          <span className="truncate font-mono text-xs text-foreground">{proposal.path}</span>
          <span className="text-2xs text-emerald-400">+{proposal.additions}</span>
          <span className="text-2xs text-red-400">-{proposal.deletions}</span>
          <Badge
            variant={
              proposal.status === 'accepted'
                ? 'success'
                : proposal.status === 'rejected'
                  ? 'error'
                  : 'warning'
            }
          >
            {proposal.status}
          </Badge>
        </div>

        <div className="flex items-center gap-1.5">
          <Button variant="success" size="xs" onClick={() => onAccept(proposal.id)}>
            <Check className="h-3 w-3" /> Accept File
          </Button>
          <Button variant="danger" size="xs" onClick={() => onReject(proposal.id)}>
            <X className="h-3 w-3" /> Reject
          </Button>
          <Button variant="ghost" size="xs" onClick={onClose}>
            Close Diff
          </Button>
        </div>
      </div>

      <div className="border-b border-border bg-surface-elevated px-3 py-1 text-2xs text-foreground-muted">
        Reason: {proposal.reason}
      </div>

      <div className="min-h-0 flex-1">
        <DiffEditor
          height="100%"
          theme="vs-dark"
          language={proposal.language}
          original={proposal.originalContent}
          modified={proposal.modifiedContent}
          options={{
            readOnly: true,
            renderSideBySide: true,
            minimap: { enabled: false },
            fontSize: 13,
            scrollBeyondLastLine: false,
            automaticLayout: true,
          }}
        />
      </div>
    </div>
  );
}
