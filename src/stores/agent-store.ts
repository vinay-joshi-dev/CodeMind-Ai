import { create } from 'zustand';
import type {
  AgentActivityEntry,
  AgentMessage,
  AgentState,
  AgentTask,
  FileChangeProposal,
  ValidationCheckResult,
} from '@/types/agent';
import type { DecisionConflict, DecisionMemory, DecisionSuggestion } from '@/types/memory';
import type { IntentPlan } from '@/types/intent';
import {
  createId,
  localAgentRepo,
  localMemoryRepo,
} from '@/lib/storage/local-repositories';
import { assertAgentTransition } from '@/features/agent/state-machine';
import { executeTypedAgentTool } from '@/features/agent/tools';
import { defaultContextRetriever } from '@/features/project/context-retriever';
import {
  confirmSuggestedDecision,
  detectLocalDecisionConflicts,
  supersedeDecision,
} from '@/features/memory/service';
import { computeDiffStats } from '@/utils/diff';
import { detectLanguageFromPath } from '@/utils/language';
import { useProjectStore } from './project-store';
import { useEditorStore } from './editor-store';
import { useSettingsStore } from './settings-store';
import { useUIStore } from './ui-store';

interface AgentOrchestratorState {
  tasks: AgentTask[];
  activeTask: AgentTask | null;
  messages: AgentMessage[];
  abortController: AbortController | null;

  loadProjectAgentData: (projectId: string) => Promise<void>;
  runAgentPrompt: (prompt: string, intentPlan?: IntentPlan) => Promise<void>;
  cancelActiveTask: () => Promise<void>;
  setProposalStatus: (proposalId: string, status: 'accepted' | 'rejected') => Promise<void>;
  acceptAllProposals: () => Promise<void>;
  rejectAllProposals: () => Promise<void>;
  resolveDecisionConflict: (
    decisionId: string,
    resolution: 'preserve' | 'supersede',
  ) => Promise<void>;
  confirmSuggestedMemory: (suggestionId: string, accept: boolean) => Promise<void>;
  applyApprovedChanges: () => Promise<void>;
  undoAppliedTask: (taskId: string) => Promise<void>;
  clearChatHistory: (projectId: string) => Promise<void>;
}

function makeActivity(
  state: AgentState,
  message: string,
  opts?: { tool?: AgentActivityEntry['tool']; detail?: string; status?: AgentActivityEntry['status'] },
): AgentActivityEntry {
  return {
    id: createId('act'),
    timestamp: Date.now(),
    state,
    tool: opts?.tool,
    message,
    detail: opts?.detail,
    status: opts?.status ?? 'info',
  };
}

export const useAgentStore = create<AgentOrchestratorState>((set, get) => ({
  tasks: [],
  activeTask: null,
  messages: [],
  abortController: null,

  async loadProjectAgentData(projectId: string) {
    const [tasks, messages] = await Promise.all([
      localAgentRepo.listTasks(projectId),
      localAgentRepo.listMessages(projectId),
    ]);
    set({
      tasks,
      messages,
      activeTask: tasks[0] ?? null,
    });
  },

  async runAgentPrompt(prompt: string, intentPlan?: IntentPlan) {
    const projectStore = useProjectStore.getState();
    const editorStore = useEditorStore.getState();
    const settingsStore = useSettingsStore.getState();
    const uiStore = useUIStore.getState();

    const project = projectStore.activeProject;
    const projectIndex = projectStore.projectIndex;
    if (!project || !projectIndex) {
      throw new Error('Open a project before running Agent Mode.');
    }

    const controller = new AbortController();
    const now = Date.now();
    const userMsg: AgentMessage = {
      id: createId('msg'),
      projectId: project.id,
      role: 'user',
      content: prompt,
      createdAt: now,
    };
    await localAgentRepo.addMessage(userMsg);

    let currentState: AgentState = 'IDLE';
    currentState = assertAgentTransition(currentState, 'UNDERSTANDING');

    let task: AgentTask = {
      id: createId('task'),
      projectId: project.id,
      prompt,
      state: currentState,
      planSummary: '',
      steps: [],
      proposals: [],
      decisionConflicts: [],
      suggestedDecisions: [],
      activities: [makeActivity('UNDERSTANDING', 'Inspecting project structure and Decision Memory...')],
      createdAt: now,
      updatedAt: now,
    };

    await localAgentRepo.upsertTask(task);
    set((s) => ({
      activeTask: task,
      tasks: [task, ...s.tasks.filter((t) => t.id !== task.id)],
      messages: [...s.messages, userMsg],
      abortController: controller,
    }));

    const pushActivity = async (entry: AgentActivityEntry, nextState?: AgentState) => {
      if (nextState && nextState !== task.state) {
        currentState = assertAgentTransition(task.state, nextState);
      }
      task = {
        ...task,
        state: nextState ?? task.state,
        activities: [...task.activities, entry],
        updatedAt: Date.now(),
      };
      await localAgentRepo.upsertTask(task);
      set((s) => ({
        activeTask: task,
        tasks: s.tasks.map((t) => (t.id === task.id ? task : t)),
      }));
      uiStore.appendLog('ai', `[${task.state}] ${entry.message}`, entry.status === 'error' ? 'error' : 'info');
    };

    try {
      // Tool 1-4: Project understanding via typed tools
      const memories = await localMemoryRepo.listByProject(project.id);
      const toolCtx = {
        projectId: project.id,
        files: projectStore.files,
        projectIndex,
        memories,
        currentFilePath: editorStore.activeFilePath,
        selectedCode: editorStore.selectedCode,
        onProposeChange: () => {},
        onSuggestDecision: () => {},
        onRunValidation: async () => ({
          passed: true,
          engine: 'static-typescript' as const,
          errors: [],
          summary: 'ok',
        }),
      };

      await executeTypedAgentTool('get_project_structure', {}, toolCtx);
      await pushActivity(
        makeActivity('UNDERSTANDING', `Indexed ${projectIndex.totalFiles} project files`, {
          tool: 'get_project_structure',
          status: 'success',
        }),
      );

      await executeTypedAgentTool('inspect_dependencies', {}, toolCtx);
      const retrievedFiles = defaultContextRetriever.retrieve(
        prompt,
        projectStore.files,
        projectIndex,
        {
          currentFilePath: editorStore.activeFilePath ?? undefined,
          explicitPaths: intentPlan?.filesAffected,
          maxFiles: 10,
          maxTotalChars: 40_000,
        },
      );

      const relatedDecisions = (await executeTypedAgentTool(
        'get_decision_memory',
        { query: prompt, targetPaths: retrievedFiles.map((f) => f.path) },
        toolCtx,
      )) as DecisionMemory[];

      await pushActivity(
        makeActivity(
          'PLANNING',
          `Retrieved ${retrievedFiles.length} relevant files and ${relatedDecisions.length} Decision Memories.`,
          { tool: 'get_decision_memory', status: 'info' },
        ),
        'PLANNING',
      );

      const { settings } = settingsStore;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (settings.preferredProvider === 'gemini' && settings.localByokKeys.gemini) {
        headers['x-gemini-key'] = settings.localByokKeys.gemini;
      }
      if (settings.preferredProvider === 'groq' && settings.localByokKeys.groq) {
        headers['x-groq-key'] = settings.localByokKeys.groq;
      }

      const activeFileObj = editorStore.activeFilePath
        ? projectStore.files.find((f) => f.path === editorStore.activeFilePath)
        : undefined;

      const response = await fetch('/api/ai/agent', {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          config: {
            provider: settings.preferredProvider,
            model: settings.preferredModel,
            baseUrl: settings.preferredProvider === 'ollama' ? settings.ollamaBaseUrl : undefined,
          },
          prompt,
          projectSummary: projectIndex.summary,
          fileTree: projectIndex.fileTree,
          currentFile: activeFileObj
            ? { path: activeFileObj.path, content: activeFileObj.content }
            : undefined,
          selectedCode: editorStore.selectedCode || undefined,
          relevantFiles: retrievedFiles.map((f) => ({ path: f.path, content: f.content })),
          relatedDecisions: relatedDecisions.map((d) => ({
            id: d.id,
            title: d.title,
            decision: d.decision,
            rationale: d.rationale,
            affectedFiles: d.affectedFiles,
            status: d.status,
          })),
          intentPlanContext: intentPlan
            ? `Intent: ${intentPlan.detectedIntent}\nSolution: ${intentPlan.proposedSolution}\nSteps: ${intentPlan.implementationSteps.map((s) => s.title).join('; ')}`
            : undefined,
        }),
      });

      if (!response.ok) {
        const errPayload = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
        throw new Error(errPayload.message || errPayload.error || `Agent API failed (${response.status})`);
      }

      const data = (await response.json()) as {
        proposal: {
          planSummary: string;
          steps: string[];
          fileChanges: Array<{
            path: string;
            action: 'create' | 'edit' | 'delete';
            content: string;
            reason: string;
          }>;
          decisionConflicts: Array<{
            decisionId: string;
            decisionTitle: string;
            proposedChange: string;
            consequences: string[];
            severity: 'high' | 'medium';
          }>;
          suggestedDecisions: Array<{
            title: string;
            context: string;
            decision: string;
            rationale: string;
            alternatives: string[];
            consequences: string[];
            affectedFiles: string[];
            category: DecisionMemory['category'];
          }>;
        };
      };

      // Build diff proposals grounded in current file versions
      const proposals: FileChangeProposal[] = data.proposal.fileChanges.map((fc) => {
        const existing = projectStore.files.find((f) => f.path === fc.path);
        const originalContent = existing?.content ?? '';
        const modifiedContent = fc.action === 'delete' ? '' : fc.content;
        const stats = computeDiffStats(originalContent, modifiedContent);
        return {
          id: createId('prop'),
          path: fc.path,
          action: fc.action,
          originalContent,
          modifiedContent,
          baseVersion: existing?.version ?? 0,
          language: existing?.language ?? detectLanguageFromPath(fc.path),
          reason: fc.reason,
          additions: stats.additions,
          deletions: stats.deletions,
          status: 'pending',
        };
      });

      // Merge AI-detected conflicts with local heuristic conflict detection
      const aiConflicts: DecisionConflict[] = data.proposal.decisionConflicts.map((c) => {
        const mem = memories.find((m) => m.id === c.decisionId);
        return {
          decisionId: c.decisionId,
          decisionTitle: c.decisionTitle,
          originalDecision: mem?.decision ?? 'Recorded accepted project decision',
          originalRationale: mem?.rationale ?? '',
          proposedChange: c.proposedChange,
          affectedFiles: mem?.affectedFiles ?? [],
          consequences: c.consequences,
          severity: c.severity,
          resolution: 'pending',
        };
      });

      const localConflicts = detectLocalDecisionConflicts(
        memories,
        proposals.map((p) => p.path),
        `${data.proposal.planSummary} ${prompt}`,
      ).filter((lc) => !aiConflicts.some((ac) => ac.decisionId === lc.decisionId));

      const decisionConflicts = [...aiConflicts, ...localConflicts];

      const suggestedDecisions: DecisionSuggestion[] = data.proposal.suggestedDecisions.map((sd) => ({
        id: createId('sugg'),
        projectId: project.id,
        title: sd.title,
        context: sd.context,
        decision: sd.decision,
        rationale: sd.rationale,
        alternatives: sd.alternatives,
        consequences: sd.consequences,
        affectedFiles: sd.affectedFiles,
        category: sd.category,
        source: 'agent',
        createdAt: Date.now(),
      }));

      const nextState: AgentState = proposals.length > 0 ? 'WAITING_FOR_APPROVAL' : 'COMPLETED';
      currentState = assertAgentTransition(task.state, nextState);

      task = {
        ...task,
        state: currentState,
        planSummary: data.proposal.planSummary,
        steps: data.proposal.steps,
        proposals,
        decisionConflicts,
        suggestedDecisions,
        activities: [
          ...task.activities,
          makeActivity(
            currentState,
            proposals.length > 0
              ? `Generated ${proposals.length} file change proposal(s). Waiting for diff review.`
              : 'Analysis complete with no file changes required.',
            { status: 'success' },
          ),
        ],
        updatedAt: Date.now(),
      };

      await localAgentRepo.upsertTask(task);

      const assistantMsg: AgentMessage = {
        id: createId('msg'),
        projectId: project.id,
        taskId: task.id,
        role: 'assistant',
        content: [
          `**Plan:** ${task.planSummary}`,
          task.steps.length > 0 ? `\n**Steps:**\n${task.steps.map((st, idx) => `${idx + 1}. ${st}`).join('\n')}` : '',
          proposals.length > 0
            ? `\n**Proposed Changes (${proposals.length}):** ${proposals.map((p) => `\`${p.path}\` (${p.action}, +${p.additions}/-${p.deletions})`).join(', ')}`
            : '',
          decisionConflicts.length > 0
            ? `\n⚠️ **Decision Memory Conflicts (${decisionConflicts.length}):** Resolve before applying changes.`
            : '',
        ]
          .filter(Boolean)
          .join('\n'),
        createdAt: Date.now(),
      };
      await localAgentRepo.addMessage(assistantMsg);

      set((s) => ({
        activeTask: task,
        tasks: s.tasks.map((t) => (t.id === task.id ? task : t)),
        messages: [...s.messages, assistantMsg],
        abortController: null,
      }));

      if (proposals[0]) {
        useEditorStore.getState().openDiffProposal(proposals[0]);
        useUIStore.getState().setRightPanelMode('diff');
      }
    } catch (err) {
      const isCancelled = controller.signal.aborted || (err instanceof Error && err.name === 'AbortError');
      const terminalState: AgentState = isCancelled ? 'CANCELLED' : 'FAILED';
      const errorMessage = isCancelled
        ? 'Agent task cancelled by user.'
        : err instanceof Error
          ? err.message
          : 'Agent execution failed.';

      task = {
        ...task,
        state: terminalState,
        error: errorMessage,
        activities: [
          ...task.activities,
          makeActivity(terminalState, errorMessage, { status: isCancelled ? 'warning' : 'error' }),
        ],
        updatedAt: Date.now(),
      };
      await localAgentRepo.upsertTask(task);

      const systemMsg: AgentMessage = {
        id: createId('msg'),
        projectId: project.id,
        taskId: task.id,
        role: 'system',
        content: errorMessage,
        createdAt: Date.now(),
      };
      await localAgentRepo.addMessage(systemMsg);

      set((s) => ({
        activeTask: task,
        tasks: s.tasks.map((t) => (t.id === task.id ? task : t)),
        messages: [...s.messages, systemMsg],
        abortController: null,
      }));
    }
  },

  async cancelActiveTask() {
    const { abortController, activeTask } = get();
    if (abortController) {
      abortController.abort();
    }
    if (activeTask && !['COMPLETED', 'FAILED', 'CANCELLED'].includes(activeTask.state)) {
      const updated: AgentTask = {
        ...activeTask,
        state: 'CANCELLED',
        error: 'Cancelled by user.',
        activities: [
          ...activeTask.activities,
          makeActivity('CANCELLED', 'Task cancelled by user.', { status: 'warning' }),
        ],
        updatedAt: Date.now(),
      };
      await localAgentRepo.upsertTask(updated);
      set((s) => ({
        activeTask: updated,
        tasks: s.tasks.map((t) => (t.id === updated.id ? updated : t)),
        abortController: null,
      }));
    }
  },

  async setProposalStatus(proposalId, status) {
    const active = get().activeTask;
    if (!active) return;
    const proposals = active.proposals.map((p) => (p.id === proposalId ? { ...p, status } : p));
    const updated = { ...active, proposals, updatedAt: Date.now() };
    await localAgentRepo.upsertTask(updated);
    set((s) => ({
      activeTask: updated,
      tasks: s.tasks.map((t) => (t.id === updated.id ? updated : t)),
    }));
  },

  async acceptAllProposals() {
    const active = get().activeTask;
    if (!active) return;
    const proposals = active.proposals.map((p) => ({ ...p, status: 'accepted' as const }));
    const updated = { ...active, proposals, updatedAt: Date.now() };
    await localAgentRepo.upsertTask(updated);
    set((s) => ({
      activeTask: updated,
      tasks: s.tasks.map((t) => (t.id === updated.id ? updated : t)),
    }));
  },

  async rejectAllProposals() {
    const active = get().activeTask;
    if (!active) return;
    const proposals = active.proposals.map((p) => ({ ...p, status: 'rejected' as const }));
    const updated: AgentTask = {
      ...active,
      state: 'CANCELLED',
      proposals,
      activities: [
        ...active.activities,
        makeActivity('CANCELLED', 'All proposed changes rejected by user.', { status: 'warning' }),
      ],
      updatedAt: Date.now(),
    };
    await localAgentRepo.upsertTask(updated);
    useEditorStore.getState().openDiffProposal(null);
    set((s) => ({
      activeTask: updated,
      tasks: s.tasks.map((t) => (t.id === updated.id ? updated : t)),
    }));
  },

  async resolveDecisionConflict(decisionId, resolution) {
    const active = get().activeTask;
    if (!active) return;

    if (resolution === 'supersede') {
      const memories = await localMemoryRepo.listByProject(active.projectId);
      const oldMem = memories.find((m) => m.id === decisionId);
      const conflict = active.decisionConflicts.find((c) => c.decisionId === decisionId);
      if (oldMem && conflict) {
        await supersedeDecision(oldMem, {
          projectId: active.projectId,
          title: `Supersedes: ${oldMem.title}`,
          context: `Superseded during Agent Task: ${active.prompt}`,
          decision: conflict.proposedChange,
          rationale: active.planSummary || 'Explicitly superseded by developer during diff review.',
          alternatives: [oldMem.decision],
          consequences: conflict.consequences,
          affectedFiles: conflict.affectedFiles,
          category: oldMem.category,
          source: 'agent',
        });
      }
    }

    const decisionConflicts = active.decisionConflicts.map((c) =>
      c.decisionId === decisionId ? { ...c, resolution } : c,
    );
    const updated = { ...active, decisionConflicts, updatedAt: Date.now() };
    await localAgentRepo.upsertTask(updated);
    set((s) => ({
      activeTask: updated,
      tasks: s.tasks.map((t) => (t.id === updated.id ? updated : t)),
    }));
  },

  async confirmSuggestedMemory(suggestionId, accept) {
    const active = get().activeTask;
    if (!active) return;
    const suggestion = active.suggestedDecisions.find((sd) => sd.id === suggestionId);
    if (suggestion && accept) {
      await confirmSuggestedDecision(suggestion, 'accepted');
    }
    const remaining = active.suggestedDecisions.filter((sd) => sd.id !== suggestionId);
    const updated = { ...active, suggestedDecisions: remaining, updatedAt: Date.now() };
    await localAgentRepo.upsertTask(updated);
    set((s) => ({
      activeTask: updated,
      tasks: s.tasks.map((t) => (t.id === updated.id ? updated : t)),
    }));
  },

  async applyApprovedChanges() {
    const active = get().activeTask;
    if (!active || active.state !== 'WAITING_FOR_APPROVAL') return;

    const unresolvedConflicts = active.decisionConflicts.filter((c) => c.resolution === 'pending');
    if (unresolvedConflicts.length > 0) {
      throw new Error('Resolve all Decision Memory conflicts before applying edits.');
    }

    const approved = active.proposals.filter((p) => p.status === 'accepted');
    if (approved.length === 0) {
      throw new Error('Accept at least one file change before applying.');
    }

    const projectStore = useProjectStore.getState();
    const editorStore = useEditorStore.getState();
    const uiStore = useUIStore.getState();

    // Detect concurrent user edits made while the agent task was waiting
    const conflictedProposals = approved.map((p) => {
      const current = projectStore.files.find((f) => f.path === p.path);
      const hasUserConflict =
        (p.action === 'edit' || p.action === 'delete') &&
        current !== undefined &&
        current.version !== p.baseVersion;
      const dirtyInEditor = Boolean(editorStore.dirtyFiles[p.path]);
      return { ...p, conflictWithUserEdit: hasUserConflict || dirtyInEditor };
    });

    if (conflictedProposals.some((p) => p.conflictWithUserEdit)) {
      const updated = {
        ...active,
        proposals: active.proposals.map(
          (orig) => conflictedProposals.find((c) => c.id === orig.id) ?? orig,
        ),
        activities: [
          ...active.activities,
          makeActivity(
            'WAITING_FOR_APPROVAL',
            'Detected concurrent local edits on target files. Save or review conflicts before applying.',
            { status: 'warning' },
          ),
        ],
        updatedAt: Date.now(),
      };
      await localAgentRepo.upsertTask(updated);
      set((s) => ({
        activeTask: updated,
        tasks: s.tasks.map((t) => (t.id === updated.id ? updated : t)),
      }));
      throw new Error('Concurrent edit conflict detected on one or more approved files.');
    }

    // Snapshot project before applying edits for instant undo
    const snapshot = await projectStore.createSnapshot(
      `Before Agent: ${active.prompt.slice(0, 48)}`,
      'agent',
      active.id,
    );

    let task: AgentTask = {
      ...active,
      state: assertAgentTransition(active.state, 'EDITING'),
      snapshotIdBeforeApply: snapshot?.id,
      activities: [
        ...active.activities,
        makeActivity('EDITING', `Applying ${approved.length} approved file change(s)...`, {
          tool: 'edit_file',
        }),
      ],
      updatedAt: Date.now(),
    };
    await localAgentRepo.upsertTask(task);
    set({ activeTask: task });

    for (const proposal of approved) {
      if (proposal.action === 'delete') {
        await projectStore.deleteFile(proposal.path);
        editorStore.closeTab(proposal.path);
      } else {
        await projectStore.upsertFile(proposal.path, proposal.modifiedContent);
        editorStore.markFileSaved(proposal.path);
      }
    }

    // Move to VALIDATING
    task = {
      ...task,
      state: assertAgentTransition(task.state, 'VALIDATING'),
      activities: [
        ...task.activities,
        makeActivity('VALIDATING', 'Running static TypeScript & JSON validation...', {
          tool: 'run_validation',
        }),
      ],
      updatedAt: Date.now(),
    };
    await localAgentRepo.upsertTask(task);
    set({ activeTask: task });

    let validationResult: ValidationCheckResult;
    try {
      const latestFiles = useProjectStore.getState().files;
      const valRes = await fetch('/api/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          files: latestFiles.map((f) => ({ path: f.path, content: f.content })),
        }),
      });
      validationResult = (await valRes.json()) as ValidationCheckResult;
    } catch {
      validationResult = {
        passed: false,
        engine: 'static-typescript',
        errors: [{ file: 'workspace', message: 'Validation endpoint failed.', severity: 'error' }],
        summary: 'Validation request failed.',
      };
    }

    uiStore.setProblems(
      validationResult.errors.map((e, idx) => ({
        id: `prob_${idx}`,
        file: e.file,
        line: e.line,
        column: e.column,
        message: e.message,
        severity: e.severity,
      })),
    );

    const finalState = assertAgentTransition(task.state, 'COMPLETED');
    task = {
      ...task,
      state: finalState,
      validationResult,
      activities: [
        ...task.activities,
        makeActivity(finalState, validationResult.summary, {
          tool: 'run_validation',
          status: validationResult.passed ? 'success' : 'warning',
        }),
      ],
      updatedAt: Date.now(),
    };
    await localAgentRepo.upsertTask(task);
    editorStore.openDiffProposal(null);

    set((s) => ({
      activeTask: task,
      tasks: s.tasks.map((t) => (t.id === task.id ? task : t)),
    }));
  },

  async undoAppliedTask(taskId) {
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task?.snapshotIdBeforeApply) return;
    await useProjectStore.getState().restoreSnapshot(task.snapshotIdBeforeApply);
    useUIStore.getState().appendLog('ai', `Reverted changes from task "${task.prompt.slice(0, 40)}"`, 'info');
  },

  async clearChatHistory(projectId) {
    await localAgentRepo.clearMessages(projectId);
    set({ messages: [] });
  },
}));
