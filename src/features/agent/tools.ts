import { z } from 'zod';
import type { ProjectFile, ProjectIndex } from '@/types/project';
import type { DecisionMemory } from '@/types/memory';
import type { AgentToolName, FileChangeProposal, ValidationCheckResult } from '@/types/agent';
import { normalizeProjectPath } from '@/lib/security/path-guard';
import { computeDiffStats } from '@/utils/diff';
import { detectLanguageFromPath } from '@/utils/language';
import { retrieveRelevantDecisions } from '@/features/memory/service';
import { createId } from '@/lib/storage/local-repositories';

export interface AgentToolExecutionContext {
  projectId: string;
  files: ProjectFile[];
  projectIndex: ProjectIndex;
  memories: DecisionMemory[];
  currentFilePath: string | null;
  selectedCode: string;
  onProposeChange: (proposal: FileChangeProposal) => void;
  onSuggestDecision: (memory: DecisionMemory) => void;
  onRunValidation: (files: Array<{ path: string; content: string }>) => Promise<ValidationCheckResult>;
}

export interface AgentToolDefinition<TSchema extends z.ZodTypeAny = z.ZodTypeAny> {
  name: AgentToolName;
  description: string;
  schema: TSchema;
  execute: (input: z.infer<TSchema>, ctx: AgentToolExecutionContext) => Promise<unknown>;
}

export const listFilesSchema = z.object({
  directory: z.string().optional(),
});

export const readFileSchema = z.object({
  path: z.string().min(1),
});

export const createFileSchema = z.object({
  path: z.string().min(1),
  content: z.string(),
  reason: z.string().min(1),
});

export const editFileSchema = z.object({
  path: z.string().min(1),
  content: z.string(),
  reason: z.string().min(1),
});

export const deleteFileSchema = z.object({
  path: z.string().min(1),
  reason: z.string().min(1),
});

export const searchProjectSchema = z.object({
  query: z.string().min(1),
  maxResults: z.number().int().min(1).max(50).default(20),
});

export const emptyToolSchema = z.object({});

export const inspectImportsSchema = z.object({
  path: z.string().min(1),
});

export const getDecisionMemorySchema = z.object({
  query: z.string().default(''),
  targetPaths: z.array(z.string()).default([]),
});

export const saveDecisionMemorySchema = z.object({
  title: z.string().min(3),
  context: z.string().min(3),
  decision: z.string().min(3),
  rationale: z.string().min(3),
  alternatives: z.array(z.string()).default([]),
  consequences: z.array(z.string()).default([]),
  affectedFiles: z.array(z.string()).default([]),
  category: z.enum([
    'Architecture',
    'Database',
    'Frontend',
    'Backend',
    'API',
    'Security',
    'Performance',
    'Dependencies',
    'Design',
    'Business Logic',
  ]),
});

export const AGENT_TOOLS = {
  list_files: {
    name: 'list_files',
    description: 'List indexed project files, optionally filtered by directory prefix.',
    schema: listFilesSchema,
    async execute(input, ctx) {
      const prefix = input.directory ? normalizeProjectPath(input.directory) : '';
      return ctx.projectIndex.fileTree.filter((p) => !prefix || p.startsWith(prefix));
    },
  } satisfies AgentToolDefinition<typeof listFilesSchema>,

  read_file: {
    name: 'read_file',
    description: 'Read exact contents of an existing project file.',
    schema: readFileSchema,
    async execute(input, ctx) {
      const safePath = normalizeProjectPath(input.path);
      const found = ctx.files.find((f) => f.path === safePath);
      if (!found) {
        throw new Error(`File not found: ${safePath}`);
      }
      return { path: found.path, language: found.language, version: found.version, content: found.content };
    },
  } satisfies AgentToolDefinition<typeof readFileSchema>,

  create_file: {
    name: 'create_file',
    description: 'Propose creating a new file (staged for diff review and user approval).',
    schema: createFileSchema,
    async execute(input, ctx) {
      const safePath = normalizeProjectPath(input.path);
      const existing = ctx.files.find((f) => f.path === safePath);
      if (existing) {
        throw new Error(`Cannot create existing file: ${safePath}. Use edit_file instead.`);
      }
      const stats = computeDiffStats('', input.content);
      const proposal: FileChangeProposal = {
        id: createId('prop'),
        path: safePath,
        action: 'create',
        originalContent: '',
        modifiedContent: input.content,
        baseVersion: 0,
        language: detectLanguageFromPath(safePath),
        reason: input.reason,
        additions: stats.additions,
        deletions: stats.deletions,
        status: 'pending',
      };
      ctx.onProposeChange(proposal);
      return { staged: true, proposalId: proposal.id, path: safePath, action: 'create' };
    },
  } satisfies AgentToolDefinition<typeof createFileSchema>,

  edit_file: {
    name: 'edit_file',
    description: 'Propose editing an existing file (staged for diff review and user approval).',
    schema: editFileSchema,
    async execute(input, ctx) {
      const safePath = normalizeProjectPath(input.path);
      const existing = ctx.files.find((f) => f.path === safePath);
      if (!existing) {
        throw new Error(`Cannot edit missing file: ${safePath}. Use create_file instead.`);
      }
      const stats = computeDiffStats(existing.content, input.content);
      const proposal: FileChangeProposal = {
        id: createId('prop'),
        path: safePath,
        action: 'edit',
        originalContent: existing.content,
        modifiedContent: input.content,
        baseVersion: existing.version,
        language: existing.language,
        reason: input.reason,
        additions: stats.additions,
        deletions: stats.deletions,
        status: 'pending',
      };
      ctx.onProposeChange(proposal);
      return { staged: true, proposalId: proposal.id, path: safePath, action: 'edit' };
    },
  } satisfies AgentToolDefinition<typeof editFileSchema>,

  delete_file: {
    name: 'delete_file',
    description: 'Propose deleting a file (requires explicit user approval before deletion).',
    schema: deleteFileSchema,
    async execute(input, ctx) {
      const safePath = normalizeProjectPath(input.path);
      const existing = ctx.files.find((f) => f.path === safePath);
      if (!existing) {
        throw new Error(`Cannot delete missing file: ${safePath}`);
      }
      const stats = computeDiffStats(existing.content, '');
      const proposal: FileChangeProposal = {
        id: createId('prop'),
        path: safePath,
        action: 'delete',
        originalContent: existing.content,
        modifiedContent: '',
        baseVersion: existing.version,
        language: existing.language,
        reason: input.reason,
        additions: 0,
        deletions: stats.deletions,
        status: 'pending',
      };
      ctx.onProposeChange(proposal);
      return { staged: true, proposalId: proposal.id, path: safePath, action: 'delete' };
    },
  } satisfies AgentToolDefinition<typeof deleteFileSchema>,

  search_project: {
    name: 'search_project',
    description: 'Search indexed project files for matching text lines.',
    schema: searchProjectSchema,
    async execute(input, ctx) {
      const q = input.query.toLowerCase();
      const matches: Array<{ path: string; line: number; preview: string }> = [];

      for (const file of ctx.files) {
        const lines = file.content.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          if (lines[i]?.toLowerCase().includes(q)) {
            matches.push({
              path: file.path,
              line: i + 1,
              preview: (lines[i] ?? '').trim().slice(0, 160),
            });
            if (matches.length >= input.maxResults) return matches;
          }
        }
      }
      return matches;
    },
  } satisfies AgentToolDefinition<typeof searchProjectSchema>,

  get_project_structure: {
    name: 'get_project_structure',
    description: 'Return project summary, detected frameworks, languages, and file tree.',
    schema: emptyToolSchema,
    async execute(_input, ctx) {
      return {
        frameworks: ctx.projectIndex.frameworks,
        languages: ctx.projectIndex.languages,
        totalFiles: ctx.projectIndex.totalFiles,
        configFiles: ctx.projectIndex.configFiles,
        fileTree: ctx.projectIndex.fileTree,
      };
    },
  } satisfies AgentToolDefinition<typeof emptyToolSchema>,

  inspect_dependencies: {
    name: 'inspect_dependencies',
    description: 'Inspect dependencies and devDependencies from package.json.',
    schema: emptyToolSchema,
    async execute(_input, ctx) {
      return {
        dependencies: ctx.projectIndex.dependencies,
        devDependencies: ctx.projectIndex.devDependencies,
      };
    },
  } satisfies AgentToolDefinition<typeof emptyToolSchema>,

  inspect_imports: {
    name: 'inspect_imports',
    description: 'Inspect extracted imports and exports for a specific file.',
    schema: inspectImportsSchema,
    async execute(input, ctx) {
      const safePath = normalizeProjectPath(input.path);
      return (
        ctx.projectIndex.importGraph[safePath] ?? {
          path: safePath,
          imports: [],
          exports: [],
          symbols: [],
        }
      );
    },
  } satisfies AgentToolDefinition<typeof inspectImportsSchema>,

  get_current_file: {
    name: 'get_current_file',
    description: 'Get the currently active editor file path and content.',
    schema: emptyToolSchema,
    async execute(_input, ctx) {
      if (!ctx.currentFilePath) return null;
      const found = ctx.files.find((f) => f.path === ctx.currentFilePath);
      return found ? { path: found.path, language: found.language, content: found.content } : null;
    },
  } satisfies AgentToolDefinition<typeof emptyToolSchema>,

  get_selected_code: {
    name: 'get_selected_code',
    description: 'Get the currently selected code snippet in Monaco Editor.',
    schema: emptyToolSchema,
    async execute(_input, ctx) {
      return {
        filePath: ctx.currentFilePath,
        selectedCode: ctx.selectedCode,
      };
    },
  } satisfies AgentToolDefinition<typeof emptyToolSchema>,

  run_validation: {
    name: 'run_validation',
    description: 'Run static TypeScript/JSON validation (or WebContainer validation) on workspace files.',
    schema: emptyToolSchema,
    async execute(_input, ctx) {
      return ctx.onRunValidation(ctx.files.map((f) => ({ path: f.path, content: f.content })));
    },
  } satisfies AgentToolDefinition<typeof emptyToolSchema>,

  get_decision_memory: {
    name: 'get_decision_memory',
    description: 'Retrieve relevant Decision Memory records for the project.',
    schema: getDecisionMemorySchema,
    async execute(input, ctx) {
      return retrieveRelevantDecisions(ctx.memories, input.query, input.targetPaths);
    },
  } satisfies AgentToolDefinition<typeof getDecisionMemorySchema>,

  save_decision_memory: {
    name: 'save_decision_memory',
    description: 'Propose a new Decision Memory record (saved as "proposed" awaiting user confirmation).',
    schema: saveDecisionMemorySchema,
    async execute(input, ctx) {
      const now = Date.now();
      const record: DecisionMemory = {
        id: createId('mem'),
        projectId: ctx.projectId,
        title: input.title,
        context: input.context,
        decision: input.decision,
        rationale: input.rationale,
        alternatives: input.alternatives,
        consequences: input.consequences,
        affectedFiles: input.affectedFiles,
        category: input.category,
        status: 'proposed', // Never automatically accepted
        source: 'agent',
        createdAt: now,
        updatedAt: now,
      };
      ctx.onSuggestDecision(record);
      return { savedAsProposed: true, id: record.id };
    },
  } satisfies AgentToolDefinition<typeof saveDecisionMemorySchema>,
};

export async function executeTypedAgentTool<K extends AgentToolName>(
  toolName: K,
  rawInput: unknown,
  ctx: AgentToolExecutionContext,
): Promise<unknown> {
  const def = AGENT_TOOLS[toolName];
  const validated = def.schema.parse(rawInput);
  return (def.execute as (input: unknown, context: AgentToolExecutionContext) => Promise<unknown>)(
    validated,
    ctx,
  );
}
