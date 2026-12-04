'use client';

import * as React from 'react';
import { Brain, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import {
  DECISION_CATEGORIES,
  DECISION_STATUSES,
  type DecisionCategory,
  type DecisionMemory,
  type DecisionStatus,
} from '@/types/memory';
import { useProjectStore } from '@/stores/project-store';
import { createId, localMemoryRepo } from '@/lib/storage/local-repositories';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export function DecisionMemoryPanel() {
  const activeProject = useProjectStore((s) => s.activeProject);

  const [memories, setMemories] = React.useState<DecisionMemory[]>([]);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<DecisionStatus | 'all'>('all');
  const [showForm, setShowForm] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);

  const [title, setTitle] = React.useState('');
  const [context, setContext] = React.useState('');
  const [decision, setDecision] = React.useState('');
  const [rationale, setRationale] = React.useState('');
  const [alternatives, setAlternatives] = React.useState('');
  const [consequences, setConsequences] = React.useState('');
  const [affectedFiles, setAffectedFiles] = React.useState('');
  const [category, setCategory] = React.useState<DecisionCategory>('Architecture');
  const [status, setStatus] = React.useState<DecisionStatus>('accepted');

  const refresh = React.useCallback(async () => {
    if (!activeProject) return;
    const list = await localMemoryRepo.listByProject(activeProject.id);
    setMemories(list);
  }, [activeProject]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  function resetForm() {
    setEditingId(null);
    setTitle('');
    setContext('');
    setDecision('');
    setRationale('');
    setAlternatives('');
    setConsequences('');
    setAffectedFiles('');
    setCategory('Architecture');
    setStatus('accepted');
    setShowForm(false);
  }

  function startEdit(mem: DecisionMemory) {
    setEditingId(mem.id);
    setTitle(mem.title);
    setContext(mem.context);
    setDecision(mem.decision);
    setRationale(mem.rationale);
    setAlternatives(mem.alternatives.join(', '));
    setConsequences(mem.consequences.join(', '));
    setAffectedFiles(mem.affectedFiles.join(', '));
    setCategory(mem.category);
    setStatus(mem.status);
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProject || !title.trim() || !decision.trim()) return;
    const existing = editingId ? memories.find((m) => m.id === editingId) : undefined;
    const now = Date.now();
    const record: DecisionMemory = {
      id: existing?.id ?? createId('mem'),
      projectId: activeProject.id,
      title: title.trim(),
      context: context.trim() || 'Recorded in project workspace',
      decision: decision.trim(),
      rationale: rationale.trim() || 'Team engineering choice',
      alternatives: alternatives.split(',').map((s) => s.trim()).filter(Boolean),
      consequences: consequences.split(',').map((s) => s.trim()).filter(Boolean),
      affectedFiles: affectedFiles.split(',').map((s) => s.trim()).filter(Boolean),
      category,
      status,
      source: existing?.source ?? 'manual',
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await localMemoryRepo.upsert(record);
    await refresh();
    resetForm();
  }

  async function handleDelete(id: string) {
    await localMemoryRepo.delete(id);
    await refresh();
  }

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return memories.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.decision.toLowerCase().includes(q) ||
        m.rationale.toLowerCase().includes(q) ||
        m.affectedFiles.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [memories, search, statusFilter]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <div className="flex items-center gap-2">
          <Brain className="h-3.5 w-3.5 text-amber-400" />
          <span className="text-xs font-semibold text-foreground">Decision Memory</span>
        </div>
        <Button
          size="xs"
          variant="primary"
          disabled={!activeProject}
          onClick={() => {
            if (showForm) resetForm();
            else setShowForm(true);
          }}
        >
          <Plus className="h-3 w-3" /> Add
        </Button>
      </div>

      <div className="flex gap-1.5 border-b border-border p-2">
        <div className="relative flex-1">
          <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-foreground-subtle" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search decisions or files..."
            className="h-7 pl-7"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as DecisionStatus | 'all')}
          className="h-7 rounded border border-border bg-background px-1.5 text-2xs text-foreground"
        >
          <option value="all">All</option>
          {DECISION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="space-y-2 border-b border-border bg-surface-elevated p-2.5 text-xs">
          <Input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Decision title (e.g. Use Zustand for editor state)"
          />
          <Textarea
            rows={2}
            required
            value={decision}
            onChange={(e) => setDecision(e.target.value)}
            placeholder="What was decided?"
          />
          <Textarea
            rows={2}
            value={rationale}
            onChange={(e) => setRationale(e.target.value)}
            placeholder="Why? (Rationale)"
          />
          <Input
            value={context}
            onChange={(e) => setContext(e.target.value)}
            placeholder="Context / constraints"
          />
          <Input
            value={alternatives}
            onChange={(e) => setAlternatives(e.target.value)}
            placeholder="Alternatives considered (comma-separated)"
          />
          <Input
            value={affectedFiles}
            onChange={(e) => setAffectedFiles(e.target.value)}
            placeholder="Affected files (comma-separated, e.g. src/stores/)"
          />
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as DecisionCategory)}
              className="h-7 rounded border border-border bg-background px-2 text-xs text-foreground"
            >
              {DECISION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as DecisionStatus)}
              className="h-7 rounded border border-border bg-background px-2 text-xs text-foreground"
            >
              {DECISION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-1.5">
            <Button type="button" size="xs" variant="ghost" onClick={resetForm}>
              Cancel
            </Button>
            <Button type="submit" size="xs" variant="primary">
              {editingId ? 'Update' : 'Save Decision'}
            </Button>
          </div>
        </form>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto p-2.5 text-xs">
        {filtered.length === 0 ? (
          <p className="p-2 text-foreground-subtle">
            No Decision Memories recorded yet. Add architectural decisions so the AI respects project constraints and warns on conflicts.
          </p>
        ) : (
          filtered.map((mem) => (
            <div key={mem.id} className="rounded border border-border bg-background p-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="font-medium text-foreground">{mem.title}</div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(mem)}
                    className="rounded p-0.5 text-foreground-subtle hover:text-foreground"
                    title="Edit decision"
                  >
                    <Edit3 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(mem.id)}
                    className="rounded p-0.5 text-foreground-subtle hover:text-status-error"
                    title="Delete decision"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="mt-1 flex flex-wrap gap-1">
                <Badge variant="accent">{mem.category}</Badge>
                <Badge
                  variant={
                    mem.status === 'accepted'
                      ? 'success'
                      : mem.status === 'superseded' || mem.status === 'rejected'
                        ? 'error'
                        : 'warning'
                  }
                >
                  {mem.status}
                </Badge>
              </div>

              <p className="mt-1.5 text-foreground-muted">{mem.decision}</p>
              <p className="mt-1 text-[11px] text-foreground-subtle">
                <strong>Rationale:</strong> {mem.rationale}
              </p>

              {mem.affectedFiles.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {mem.affectedFiles.map((af) => (
                    <code
                      key={af}
                      className="rounded border border-border bg-surface px-1 py-0.5 font-mono text-[10px] text-foreground-muted"
                    >
                      {af}
                    </code>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
