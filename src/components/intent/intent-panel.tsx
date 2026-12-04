'use client';

import * as React from 'react';
import { ArrowRight, Check, Compass, Edit3, Send, X } from 'lucide-react';
import type { IntentPlan } from '@/types/intent';
import { useProjectStore } from '@/stores/project-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useAgentStore } from '@/stores/agent-store';
import { useUIStore } from '@/stores/ui-store';
import { createId, localIntentRepo, localMemoryRepo } from '@/lib/storage/local-repositories';
import { defaultContextRetriever } from '@/features/project/context-retriever';
import { retrieveRelevantDecisions } from '@/features/memory/service';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export function IntentPanel() {
  const activeProject = useProjectStore((s) => s.activeProject);
  const files = useProjectStore((s) => s.files);
  const projectIndex = useProjectStore((s) => s.projectIndex);
  const settings = useSettingsStore((s) => s.settings);
  const runAgentPrompt = useAgentStore((s) => s.runAgentPrompt);
  const setRightPanelMode = useUIStore((s) => s.setRightPanelMode);

  const [plans, setPlans] = React.useState<IntentPlan[]>([]);
  const [activePlan, setActivePlan] = React.useState<IntentPlan | null>(null);
  const [prompt, setPrompt] = React.useState('');
  const [followUp, setFollowUp] = React.useState('');
  const [isEditingSolution, setIsEditingSolution] = React.useState(false);
  const [editedSolution, setEditedSolution] = React.useState('');
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!activeProject) return;
    void localIntentRepo.listByProject(activeProject.id).then((loaded) => {
      setPlans(loaded);
      setActivePlan(loaded[0] ?? null);
    });
  }, [activeProject]);

  async function generatePlan(userPrompt: string, followUpMessage?: string) {
    if (!activeProject || !projectIndex) return;
    setIsGenerating(true);
    setError(null);
    try {
      const relevant = defaultContextRetriever.retrieve(userPrompt, files, projectIndex, {
        maxFiles: 10,
        maxTotalChars: 34_000,
      });
      const memories = await localMemoryRepo.listByProject(activeProject.id);
      const relatedDecisions = retrieveRelevantDecisions(
        memories,
        userPrompt,
        relevant.map((r) => r.path),
      );

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (settings.preferredProvider === 'gemini' && settings.localByokKeys.gemini) {
        headers['x-gemini-key'] = settings.localByokKeys.gemini;
      }
      if (settings.preferredProvider === 'groq' && settings.localByokKeys.groq) {
        headers['x-groq-key'] = settings.localByokKeys.groq;
      }

      const res = await fetch('/api/ai/intent', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          config: {
            provider: settings.preferredProvider,
            model: settings.preferredModel,
            baseUrl: settings.preferredProvider === 'ollama' ? settings.ollamaBaseUrl : undefined,
          },
          prompt: userPrompt,
          projectSummary: projectIndex.summary,
          relevantFiles: relevant.map((f) => ({ path: f.path, content: f.content })),
          relatedDecisions: relatedDecisions.map((d) => ({
            id: d.id,
            title: d.title,
            decision: d.decision,
            rationale: d.rationale,
            status: d.status,
          })),
          followUpMessage,
        }),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
        throw new Error(err.message || err.error || 'Intent generation failed');
      }

      const data = (await res.json()) as {
        plan: Omit<IntentPlan, 'id' | 'projectId' | 'prompt' | 'status' | 'createdAt' | 'updatedAt'>;
      };
      const now = Date.now();
      const created: IntentPlan = {
        ...data.plan,
        id: createId('intent'),
        projectId: activeProject.id,
        prompt: userPrompt,
        status: 'draft',
        createdAt: now,
        updatedAt: now,
      };
      await localIntentRepo.upsert(created);
      const updatedList = await localIntentRepo.listByProject(activeProject.id);
      setPlans(updatedList);
      setActivePlan(created);
      setPrompt('');
      setFollowUp('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Intent analysis failed.');
    } finally {
      setIsGenerating(false);
    }
  }

  async function updatePlanStatus(status: IntentPlan['status']) {
    if (!activePlan) return;
    const next: IntentPlan = { ...activePlan, status, updatedAt: Date.now() };
    await localIntentRepo.upsert(next);
    setActivePlan(next);
    setPlans((prev) => prev.map((p) => (p.id === next.id ? next : p)));
  }

  async function saveEditedSolution() {
    if (!activePlan) return;
    const next: IntentPlan = {
      ...activePlan,
      proposedSolution: editedSolution,
      updatedAt: Date.now(),
    };
    await localIntentRepo.upsert(next);
    setActivePlan(next);
    setPlans((prev) => prev.map((p) => (p.id === next.id ? next : p)));
    setIsEditingSolution(false);
  }

  async function convertToAgentTask() {
    if (!activePlan) return;
    const approved: IntentPlan = {
      ...activePlan,
      status: 'converted',
      updatedAt: Date.now(),
    };
    await localIntentRepo.upsert(approved);
    setActivePlan(approved);
    setRightPanelMode('assistant');
    await runAgentPrompt(
      `Execute approved Intent Plan: ${approved.prompt}\n\nProposed Solution:\n${approved.proposedSolution}`,
      approved,
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <div className="flex items-center gap-2">
          <Compass className="h-3.5 w-3.5 text-status-info" />
          <span className="text-xs font-semibold text-foreground">Intent Mode</span>
        </div>
        {plans.length > 0 && (
          <select
            value={activePlan?.id ?? ''}
            onChange={(e) => {
              const found = plans.find((p) => p.id === e.target.value) ?? null;
              setActivePlan(found);
            }}
            className="max-w-[160px] rounded border border-border bg-background px-1.5 py-0.5 text-2xs text-foreground"
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.detectedIntent.slice(0, 32)} ({p.status})
              </option>
            ))}
          </select>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (prompt.trim()) void generatePlan(prompt.trim());
        }}
        className="border-b border-border p-2.5"
      >
        <Textarea
          rows={2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder='Describe outcome before editing, e.g. "Make the dashboard faster"'
        />
        <div className="mt-2 flex justify-end">
          <Button
            type="submit"
            variant="primary"
            size="xs"
            disabled={!activeProject || isGenerating || !prompt.trim()}
          >
            <Send className="h-3 w-3" /> {isGenerating ? 'Analyzing...' : 'Analyze Intent'}
          </Button>
        </div>
      </form>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
        {error && (
          <div className="rounded border border-status-error/40 bg-status-error/10 p-2 text-[11px] text-red-300">
            {error}
          </div>
        )}

        {!activePlan ? (
          <p className="text-foreground-subtle">
            Intent Mode inspects your codebase first, clarifies ambiguity, identifies risks, and produces a structured plan without immediately modifying files.
          </p>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="accent">{activePlan.complexity.toUpperCase()} COMPLEXITY</Badge>
              <Badge
                variant={
                  activePlan.status === 'approved' || activePlan.status === 'converted'
                    ? 'success'
                    : activePlan.status === 'rejected'
                      ? 'error'
                      : 'warning'
                }
              >
                {activePlan.status.toUpperCase()}
              </Badge>
            </div>

            <div className="rounded border border-border bg-background p-2.5">
              <div className="text-2xs font-semibold uppercase text-foreground-subtle">
                Detected Intent & Desired Outcome
              </div>
              <p className="mt-1 font-medium text-foreground">{activePlan.detectedIntent}</p>
              <p className="mt-1 text-foreground-muted">{activePlan.desiredOutcome}</p>
            </div>

            <div className="rounded border border-border bg-background p-2.5">
              <div className="text-2xs font-semibold uppercase text-foreground-subtle">
                Existing Implementation
              </div>
              <p className="mt-1 text-foreground-muted">{activePlan.existingImplementation}</p>
            </div>

            {activePlan.potentialProblems.length > 0 && (
              <div className="rounded border border-border bg-background p-2.5">
                <div className="text-2xs font-semibold uppercase text-foreground-subtle">
                  Potential Problems
                </div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-foreground-muted">
                  {activePlan.potentialProblems.map((prob, i) => (
                    <li key={i}>{prob}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded border border-border bg-background p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-2xs font-semibold uppercase text-foreground-subtle">
                  Proposed Solution
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditedSolution(activePlan.proposedSolution);
                    setIsEditingSolution(!isEditingSolution);
                  }}
                  className="text-2xs text-accent hover:underline"
                >
                  <Edit3 className="mr-1 inline h-3 w-3" /> Edit
                </button>
              </div>
              {isEditingSolution ? (
                <div className="mt-1.5 space-y-1.5">
                  <Textarea
                    rows={4}
                    value={editedSolution}
                    onChange={(e) => setEditedSolution(e.target.value)}
                  />
                  <div className="flex justify-end gap-1">
                    <Button size="xs" variant="ghost" onClick={() => setIsEditingSolution(false)}>
                      Cancel
                    </Button>
                    <Button size="xs" variant="primary" onClick={() => void saveEditedSolution()}>
                      Save Plan
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="mt-1 whitespace-pre-wrap text-foreground-muted">
                  {activePlan.proposedSolution}
                </p>
              )}
            </div>

            <div className="rounded border border-border bg-background p-2.5">
              <div className="text-2xs font-semibold uppercase text-foreground-subtle">
                Files Affected ({activePlan.filesAffected.length})
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {activePlan.filesAffected.map((f) => (
                  <code
                    key={f}
                    className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-foreground-muted"
                  >
                    {f}
                  </code>
                ))}
              </div>
            </div>

            <div className="rounded border border-border bg-background p-2.5">
              <div className="text-2xs font-semibold uppercase text-foreground-subtle">
                Implementation Steps
              </div>
              <ol className="mt-1 list-decimal space-y-1 pl-4 text-foreground-muted">
                {activePlan.implementationSteps.map((step) => (
                  <li key={step.id}>
                    <span className="font-medium text-foreground">{step.title}:</span>{' '}
                    {step.description}
                  </li>
                ))}
              </ol>
            </div>

            {activePlan.risks.length > 0 && (
              <div className="rounded border border-border bg-background p-2.5">
                <div className="text-2xs font-semibold uppercase text-foreground-subtle">
                  Risks & Mitigation
                </div>
                <div className="mt-1 space-y-1">
                  {activePlan.risks.map((r, i) => (
                    <div key={i} className="text-[11px] text-foreground-muted">
                      <Badge variant={r.severity === 'high' ? 'error' : 'warning'}>
                        {r.severity}
                      </Badge>{' '}
                      <strong className="text-foreground">{r.title}</strong> — {r.mitigation}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded border border-border bg-background p-2.5">
              <div className="text-2xs font-semibold uppercase text-foreground-subtle">
                Validation Strategy
              </div>
              <p className="mt-1 text-foreground-muted">{activePlan.validationStrategy}</p>
            </div>

            {activePlan.clarifyingQuestions.length > 0 && (
              <div className="rounded border border-accent/30 bg-accent/10 p-2.5">
                <div className="text-2xs font-semibold uppercase text-blue-200">
                  Clarifying Questions
                </div>
                <ul className="mt-1 list-disc pl-4 text-foreground-muted">
                  {activePlan.clarifyingQuestions.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Follow-up refinement */}
            <div className="flex gap-1.5">
              <InputPlaceholder
                value={followUp}
                onChange={setFollowUp}
                onSubmit={() => {
                  if (followUp.trim()) {
                    void generatePlan(activePlan.prompt, followUp.trim());
                  }
                }}
                disabled={isGenerating}
              />
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              <Button
                size="xs"
                variant="success"
                onClick={() => void updatePlanStatus('approved')}
              >
                <Check className="h-3 w-3" /> Approve Plan
              </Button>
              <Button
                size="xs"
                variant="primary"
                onClick={() => void convertToAgentTask()}
              >
                <ArrowRight className="h-3 w-3" /> Convert to Agent Task
              </Button>
              <Button
                size="xs"
                variant="danger"
                onClick={() => void updatePlanStatus('rejected')}
              >
                <X className="h-3 w-3" /> Reject
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function InputPlaceholder({
  value,
  onChange,
  onSubmit,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  disabled: boolean;
}) {
  return (
    <>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Ask follow-up or refine plan..."
        className="h-7 flex-1 rounded border border-border bg-background px-2 text-xs text-foreground placeholder:text-foreground-subtle focus:border-accent focus:outline-none"
      />
      <Button size="xs" variant="secondary" disabled={disabled || !value.trim()} onClick={onSubmit}>
        Refine
      </Button>
    </>
  );
}
