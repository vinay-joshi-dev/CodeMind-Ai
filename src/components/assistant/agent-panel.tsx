'use client';

import * as React from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCheck,
  FileDiff,
  RotateCcw,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useAgentStore } from '@/stores/agent-store';
import { useProjectStore } from '@/stores/project-store';
import { useEditorStore } from '@/stores/editor-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useUIStore } from '@/stores/ui-store';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { defaultContextRetriever } from '@/features/project/context-retriever';
import { retrieveRelevantDecisions } from '@/features/memory/service';
import { localMemoryRepo } from '@/lib/storage/local-repositories';

export function AgentPanel() {
  const activeProject = useProjectStore((s) => s.activeProject);
  const files = useProjectStore((s) => s.files);
  const projectIndex = useProjectStore((s) => s.projectIndex);

  const activeFilePath = useEditorStore((s) => s.activeFilePath);
  const openDiffProposal = useEditorStore((s) => s.openDiffProposal);

  const settings = useSettingsStore((s) => s.settings);
  const setRightPanelMode = useUIStore((s) => s.setRightPanelMode);

  const activeTask = useAgentStore((s) => s.activeTask);
  const messages = useAgentStore((s) => s.messages);
  const runAgentPrompt = useAgentStore((s) => s.runAgentPrompt);
  const cancelActiveTask = useAgentStore((s) => s.cancelActiveTask);
  const setProposalStatus = useAgentStore((s) => s.setProposalStatus);
  const acceptAllProposals = useAgentStore((s) => s.acceptAllProposals);
  const rejectAllProposals = useAgentStore((s) => s.rejectAllProposals);
  const applyApprovedChanges = useAgentStore((s) => s.applyApprovedChanges);
  const resolveDecisionConflict = useAgentStore((s) => s.resolveDecisionConflict);
  const confirmSuggestedMemory = useAgentStore((s) => s.confirmSuggestedMemory);
  const undoAppliedTask = useAgentStore((s) => s.undoAppliedTask);
  const clearChatHistory = useAgentStore((s) => s.clearChatHistory);

  const [mode, setMode] = React.useState<'agent' | 'chat'>('agent');
  const [promptInput, setPromptInput] = React.useState('');
  const [chatStreaming, setChatStreaming] = React.useState(false);
  const [streamedReply, setStreamedReply] = React.useState('');
  const [actionError, setActionError] = React.useState<string | null>(null);
  const chatAbortRef = React.useRef<AbortController | null>(null);

  const isAgentRunning =
    activeTask !== null &&
    ['UNDERSTANDING', 'PLANNING', 'EDITING', 'VALIDATING'].includes(activeTask.state);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = promptInput.trim();
    if (!trimmed || !activeProject) return;
    setActionError(null);

    if (mode === 'agent') {
      setPromptInput('');
      try {
        await runAgentPrompt(trimmed);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Agent failed');
      }
      return;
    }

    // Streaming Q&A Chat mode
    const controller = new AbortController();
    chatAbortRef.current = controller;
    setChatStreaming(true);
    setStreamedReply('');
    setPromptInput('');

    try {
      const memories = await localMemoryRepo.listByProject(activeProject.id);
      const relevantFiles = projectIndex
        ? defaultContextRetriever.retrieve(trimmed, files, projectIndex, {
            currentFilePath: activeFilePath ?? undefined,
            maxFiles: 6,
            maxTotalChars: 24_000,
          })
        : [];
      const relatedDecisions = retrieveRelevantDecisions(
        memories,
        trimmed,
        relevantFiles.map((f) => f.path),
        6,
      );

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (settings.preferredProvider === 'gemini' && settings.localByokKeys.gemini) {
        headers['x-gemini-key'] = settings.localByokKeys.gemini;
      }
      if (settings.preferredProvider === 'groq' && settings.localByokKeys.groq) {
        headers['x-groq-key'] = settings.localByokKeys.groq;
      }

      const res = await fetch('/api/ai/stream', {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          config: {
            provider: settings.preferredProvider,
            model: settings.preferredModel,
            baseUrl: settings.preferredProvider === 'ollama' ? settings.ollamaBaseUrl : undefined,
          },
          messages: [{ role: 'user', content: trimmed }],
          projectSummary: projectIndex?.summary,
          relevantFiles: relevantFiles.map((f) => ({ path: f.path, content: f.content })),
          relatedDecisions: relatedDecisions.map((d) => ({
            title: d.title,
            decision: d.decision,
            rationale: d.rationale,
          })),
        }),
      });

      if (!res.ok || !res.body) {
        const err = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
        throw new Error(err.message || err.error || `Stream failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setStreamedReply(acc);
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        setActionError(err instanceof Error ? err.message : 'Chat stream failed.');
      }
    } finally {
      setChatStreaming(false);
      chatAbortRef.current = null;
    }
  }

  async function handleApply() {
    setActionError(null);
    try {
      await applyApprovedChanges();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not apply changes');
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <div className="flex items-center gap-2">
          <Bot className="h-3.5 w-3.5 text-accent" />
          <span className="text-xs font-semibold text-foreground">AI Assistant</span>
          {activeTask && (
            <Badge
              variant={
                activeTask.state === 'COMPLETED'
                  ? 'success'
                  : activeTask.state === 'FAILED'
                    ? 'error'
                    : activeTask.state === 'WAITING_FOR_APPROVAL'
                      ? 'warning'
                      : 'accent'
              }
            >
              {activeTask.state}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMode('agent')}
            className={`rounded px-2 py-0.5 text-2xs font-medium ${
              mode === 'agent'
                ? 'bg-accent text-white'
                : 'text-foreground-muted hover:bg-surface-hover'
            }`}
          >
            Agent
          </button>
          <button
            type="button"
            onClick={() => setMode('chat')}
            className={`rounded px-2 py-0.5 text-2xs font-medium ${
              mode === 'chat'
                ? 'bg-accent text-white'
                : 'text-foreground-muted hover:bg-surface-hover'
            }`}
          >
            Ask
          </button>
          {activeProject && messages.length > 0 && (
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={() => void clearChatHistory(activeProject.id)}
              title="Clear conversation"
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          )}
        </div>
      </div>

      {/* Scrollable Feed */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {messages.length === 0 && !streamedReply && (
          <div className="rounded border border-border bg-background p-3 text-foreground-muted">
            <p className="font-medium text-foreground">Agent Mode Ready</p>
            <p className="mt-1 text-[11px] leading-relaxed">
              Describe a feature or fix. CodeMind AI inspects the project index, checks Decision Memory for architectural rules, generates a plan, and stages file diffs for your review before editing.
            </p>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded border p-2.5 ${
              m.role === 'user'
                ? 'border-accent/30 bg-accent/10 text-foreground'
                : m.role === 'system'
                  ? 'border-status-error/30 bg-status-error/10 text-red-200'
                  : 'border-border bg-background text-foreground-muted'
            }`}
          >
            <div className="mb-1 text-2xs font-semibold uppercase tracking-wider text-foreground-subtle">
              {m.role}
            </div>
            <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>
          </div>
        ))}

        {streamedReply && (
          <div className="rounded border border-border bg-background p-2.5 text-foreground-muted">
            <div className="mb-1 text-2xs font-semibold uppercase tracking-wider text-accent">
              Streaming Answer
            </div>
            <div className="whitespace-pre-wrap leading-relaxed">{streamedReply}</div>
          </div>
        )}

        {/* Active Task Conflicts */}
        {activeTask && activeTask.decisionConflicts.length > 0 && (
          <div className="space-y-2 rounded border border-status-warning/40 bg-status-warning/10 p-2.5">
            <div className="flex items-center gap-1.5 font-semibold text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              Decision Memory Conflicts ({activeTask.decisionConflicts.length})
            </div>
            {activeTask.decisionConflicts.map((c) => (
              <div key={c.decisionId} className="rounded border border-border bg-background p-2 text-[11px]">
                <div className="font-medium text-foreground">{c.decisionTitle}</div>
                <p className="mt-1 text-foreground-muted">
                  <strong>Original:</strong> {c.originalDecision}
                </p>
                <p className="mt-0.5 text-foreground-muted">
                  <strong>Proposed:</strong> {c.proposedChange}
                </p>
                <div className="mt-2 flex items-center gap-1.5">
                  {c.resolution === 'pending' ? (
                    <>
                      <Button
                        size="xs"
                        variant="secondary"
                        onClick={() => void resolveDecisionConflict(c.decisionId, 'preserve')}
                      >
                        Preserve Decision
                      </Button>
                      <Button
                        size="xs"
                        variant="danger"
                        onClick={() => void resolveDecisionConflict(c.decisionId, 'supersede')}
                      >
                        Supersede Decision
                      </Button>
                    </>
                  ) : (
                    <Badge variant="success">Resolved: {c.resolution}</Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Active Task Diff Proposals */}
        {activeTask && activeTask.proposals.length > 0 && (
          <div className="space-y-2 rounded border border-border bg-surface-elevated p-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground">
                Proposed Changes ({activeTask.proposals.length})
              </span>
              <div className="flex items-center gap-1">
                <Button size="xs" variant="ghost" onClick={() => setRightPanelMode('diff')}>
                  Review All
                </Button>
                <Button size="xs" variant="success" onClick={() => void acceptAllProposals()}>
                  <CheckCheck className="h-3 w-3" /> Accept All
                </Button>
                <Button size="xs" variant="danger" onClick={() => void rejectAllProposals()}>
                  <X className="h-3 w-3" /> Reject
                </Button>
              </div>
            </div>

            {activeTask.proposals.map((prop) => (
              <div
                key={prop.id}
                className="flex items-center justify-between rounded border border-border bg-background px-2 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => openDiffProposal(prop)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left hover:text-accent"
                >
                  <FileDiff className="h-3.5 w-3.5 shrink-0 text-accent" />
                  <span className="truncate font-mono text-[11px]">{prop.path}</span>
                  <span className="text-2xs text-emerald-400">+{prop.additions}</span>
                  <span className="text-2xs text-red-400">-{prop.deletions}</span>
                </button>
                <div className="ml-2 flex items-center gap-1">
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
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6"
                    onClick={() => void setProposalStatus(prop.id, 'accepted')}
                    title="Accept file"
                  >
                    <Check className="h-3 w-3 text-emerald-400" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6"
                    onClick={() => void setProposalStatus(prop.id, 'rejected')}
                    title="Reject file"
                  >
                    <X className="h-3 w-3 text-red-400" />
                  </Button>
                </div>
              </div>
            ))}

            {activeTask.state === 'WAITING_FOR_APPROVAL' && (
              <Button
                variant="primary"
                size="sm"
                className="w-full"
                onClick={() => void handleApply()}
              >
                Apply Approved Changes & Validate
              </Button>
            )}

            {activeTask.state === 'COMPLETED' && activeTask.snapshotIdBeforeApply && (
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => void undoAppliedTask(activeTask.id)}
              >
                <RotateCcw className="h-3.5 w-3.5" /> Undo Applied Changes
              </Button>
            )}
          </div>
        )}

        {/* Suggested Decision Memories (require explicit confirmation) */}
        {activeTask && activeTask.suggestedDecisions.length > 0 && (
          <div className="space-y-2 rounded border border-accent/30 bg-accent/10 p-2.5">
            <div className="font-semibold text-blue-200">
              Suggested Decision Memory ({activeTask.suggestedDecisions.length})
            </div>
            <p className="text-[11px] text-foreground-muted">
              Confirm whether to record these inferred architectural decisions:
            </p>
            {activeTask.suggestedDecisions.map((sd) => (
              <div key={sd.id} className="rounded border border-border bg-background p-2 text-[11px]">
                <div className="font-medium text-foreground">{sd.title}</div>
                <p className="mt-0.5 text-foreground-muted">{sd.decision}</p>
                <div className="mt-2 flex gap-1.5">
                  <Button
                    size="xs"
                    variant="success"
                    onClick={() => void confirmSuggestedMemory(sd.id, true)}
                  >
                    Save to Memory
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => void confirmSuggestedMemory(sd.id, false)}
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {actionError && (
          <div className="rounded border border-status-error/40 bg-status-error/10 p-2 text-[11px] text-red-300">
            {actionError}
          </div>
        )}
      </div>

      {/* Prompt Composer */}
      <form onSubmit={handleSubmit} className="border-t border-border p-2.5">
        <Textarea
          rows={3}
          value={promptInput}
          onChange={(e) => setPromptInput(e.target.value)}
          placeholder={
            mode === 'agent'
              ? 'Instruct Agent Mode to inspect files, plan, and propose diffs...'
              : 'Ask a question about your codebase...'
          }
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              void handleSubmit(e);
            }
          }}
        />
        <div className="mt-2 flex items-center justify-between">
          <span className="text-2xs text-foreground-subtle">⌘/Ctrl + Enter to send</span>
          {isAgentRunning || chatStreaming ? (
            <Button
              type="button"
              variant="danger"
              size="xs"
              onClick={() => {
                if (isAgentRunning) void cancelActiveTask();
                if (chatAbortRef.current) chatAbortRef.current.abort();
              }}
            >
              <Square className="h-3 w-3" /> Cancel
            </Button>
          ) : (
            <Button
              type="submit"
              variant="primary"
              size="xs"
              disabled={!activeProject || !promptInput.trim()}
            >
              <Send className="h-3 w-3" /> {mode === 'agent' ? 'Run Agent' : 'Ask'}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
