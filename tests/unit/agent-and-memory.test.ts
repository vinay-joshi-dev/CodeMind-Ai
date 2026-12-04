import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { assertAgentTransition, canTransitionAgentState } from '@/features/agent/state-machine';
import { executeTypedAgentTool } from '@/features/agent/tools';
import { buildProjectIndex } from '@/features/project/indexer';
import {
  detectLocalDecisionConflicts,
  retrieveRelevantDecisions,
} from '@/features/memory/service';
import { runStaticProjectValidation } from '@/features/execution/static-validator';
import { classifyProviderError } from '@/lib/ai/errors';
import { parseStructuredJson } from '@/lib/ai/json-parser';
import type { DecisionMemory } from '@/types/memory';
import type { ProjectFile } from '@/types/project';

describe('Agent State Machine & Typed Tools', () => {
  it('enforces valid state machine transitions', () => {
    expect(canTransitionAgentState('IDLE', 'UNDERSTANDING')).toBe(true);
    expect(canTransitionAgentState('IDLE', 'COMPLETED')).toBe(false);
    expect(() => assertAgentTransition('IDLE', 'EDITING')).toThrow();
    expect(assertAgentTransition('WAITING_FOR_APPROVAL', 'EDITING')).toBe('EDITING');
  });

  it('executes typed tools and never auto-accepts inferred decisions', async () => {
    const files: ProjectFile[] = [
      {
        id: 'f1',
        projectId: 'p1',
        path: 'src/app.ts',
        name: 'app.ts',
        content: "import { helper } from './helper';\nexport const x = helper();",
        language: 'typescript',
        size: 60,
        version: 1,
        updatedAt: 1,
      },
      {
        id: 'f2',
        projectId: 'p1',
        path: 'package.json',
        name: 'package.json',
        content: '{"dependencies":{"zod":"^3.25.0"}}',
        language: 'json',
        size: 35,
        version: 1,
        updatedAt: 1,
      },
    ];
    const index = buildProjectIndex('p1', files);
    const proposals: unknown[] = [];
    const savedDecisions: DecisionMemory[] = [];

    const ctx = {
      projectId: 'p1',
      files,
      projectIndex: index,
      memories: [],
      currentFilePath: 'src/app.ts',
      selectedCode: 'export const x = helper();',
      onProposeChange: (p: unknown) => proposals.push(p),
      onSuggestDecision: (d: DecisionMemory) => savedDecisions.push(d),
      onRunValidation: async () => runStaticProjectValidation(files),
    };

    const listed = await executeTypedAgentTool('list_files', {}, ctx);
    expect(listed).toEqual(['package.json', 'src/app.ts']);

    const read = (await executeTypedAgentTool('read_file', { path: 'src/app.ts' }, ctx)) as {
      path: string;
    };
    expect(read.path).toBe('src/app.ts');

    await executeTypedAgentTool(
      'edit_file',
      { path: 'src/app.ts', content: 'export const x = 2;', reason: 'Simplify' },
      ctx,
    );
    expect(proposals).toHaveLength(1);

    await executeTypedAgentTool(
      'save_decision_memory',
      {
        title: 'Use Zod for tool validation',
        context: 'Agent tools need runtime validation',
        decision: 'Validate all tool inputs with Zod',
        rationale: 'Prevents malformed model arguments',
        category: 'Architecture',
      },
      ctx,
    );
    expect(savedDecisions).toHaveLength(1);
    expect(savedDecisions[0]?.status).toBe('proposed');
  });
});

describe('Decision Memory Retrieval & Conflict Detection', () => {
  const memories: DecisionMemory[] = [
    {
      id: 'mem_1',
      projectId: 'p1',
      title: 'Use Zustand instead of React Context for shared editor state',
      context: 'Multi-panel IDE updates',
      decision: 'Use Zustand for editor and sidebar state',
      rationale: 'Independent panel subscriptions avoid full-tree re-renders',
      alternatives: ['React Context', 'Redux Toolkit'],
      consequences: ['Store modules live in src/stores/'],
      affectedFiles: ['src/stores/editor-store.ts', 'src/components/editor/'],
      category: 'Frontend',
      status: 'accepted',
      source: 'manual',
      createdAt: 1,
      updatedAt: 1,
    },
  ];

  it('retrieves relevant decisions by file path and detects conflicts with rejected alternatives', () => {
    const retrieved = retrieveRelevantDecisions(memories, 'editor', ['src/stores/editor-store.ts']);
    expect(retrieved[0]?.id).toBe('mem_1');

    const conflicts = detectLocalDecisionConflicts(
      memories,
      ['src/stores/editor-store.ts'],
      'Refactor editor state to use Redux Toolkit instead',
    );
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.severity).toBe('high');
  });
});

describe('Static Validator, Error Classifier, and Structured JSON Parser', () => {
  it('detects TypeScript syntax errors and invalid JSON in memory', () => {
    const res = runStaticProjectValidation([
      { path: 'bad.json', content: '{ broken: ' },
      { path: 'ok.ts', content: 'export const a: number = 1;' },
      { path: 'bad.ts', content: 'export const = ;' },
    ]);
    expect(res.passed).toBe(false);
    expect(res.errors.some((e) => e.file === 'bad.json')).toBe(true);
    expect(res.errors.some((e) => e.file === 'bad.ts')).toBe(true);
  });

  it('classifies quota and API key errors accurately', () => {
    const quotaErr = classifyProviderError('gemini', new Error('429 RESOURCE_EXHAUSTED quota'));
    expect(quotaErr.code).toBe('QUOTA_EXHAUSTED');

    const keyErr = classifyProviderError('groq', new Error('401 invalid_api_key'));
    expect(keyErr.code).toBe('INVALID_API_KEY');
  });

  it('extracts fenced JSON and validates via Zod', () => {
    const schema = z.object({ ok: z.boolean(), count: z.number() });
    const parsed = parseStructuredJson('Here is the result:\n```json\n{"ok":true,"count":3}\n```', schema, 'gemini');
    expect(parsed).toEqual({ ok: true, count: 3 });
  });
});
