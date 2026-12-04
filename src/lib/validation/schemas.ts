import { z } from 'zod';
import { DECISION_CATEGORIES, DECISION_STATUSES } from '@/types/memory';
import { AGENT_STATES, AGENT_TOOL_NAMES } from '@/types/agent';

export const aiProviderIdSchema = z.enum(['gemini', 'groq', 'ollama']);

export const aiConfigSchema = z.object({
  provider: aiProviderIdSchema,
  model: z.string().min(1).max(120),
  baseUrl: z.string().url().optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().min(64).max(32768).optional(),
});

export const explainModeSchema = z.enum([
  'simple',
  'line-by-line',
  'execution-flow',
  'architecture',
  'complexity',
  'potential-bugs',
  'optimization',
  'best-practices',
]);

export const explainRequestSchema = z.object({
  config: aiConfigSchema,
  mode: explainModeSchema,
  filePath: z.string().min(1).max(500),
  language: z.string().min(1).max(60),
  selectedCode: z.string().min(1).max(60000),
  surroundingContext: z.string().max(40000).optional(),
  projectSummary: z.string().max(12000).optional(),
  followUpQuestion: z.string().max(4000).optional(),
  previousMessages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(20000),
      }),
    )
    .max(20)
    .optional(),
});

export const intentStepSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(2000),
  targetFiles: z.array(z.string()).max(50),
});

export const intentRiskSchema = z.object({
  title: z.string().min(1).max(200),
  severity: z.enum(['low', 'medium', 'high']),
  mitigation: z.string().min(1).max(1000),
});

export const intentStructuredOutputSchema = z.object({
  detectedIntent: z.string().min(1).max(500),
  desiredOutcome: z.string().min(1).max(1500),
  existingImplementation: z.string().min(1).max(4000),
  potentialProblems: z.array(z.string().max(600)).max(20),
  proposedSolution: z.string().min(1).max(5000),
  filesAffected: z.array(z.string().max(500)).max(100),
  implementationSteps: z.array(intentStepSchema).min(1).max(20),
  complexity: z.enum(['low', 'medium', 'high']),
  risks: z.array(intentRiskSchema).max(15),
  dependencies: z.array(z.string().max(200)).max(40),
  clarifyingQuestions: z.array(z.string().max(500)).max(10),
  validationStrategy: z.string().min(1).max(2000),
});

export const intentRequestSchema = z.object({
  config: aiConfigSchema,
  prompt: z.string().min(3).max(8000),
  projectSummary: z.string().max(12000),
  relevantFiles: z
    .array(
      z.object({
        path: z.string().max(500),
        content: z.string().max(30000),
      }),
    )
    .max(20),
  relatedDecisions: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        decision: z.string(),
        rationale: z.string(),
        status: z.enum(DECISION_STATUSES),
      }),
    )
    .max(20),
  followUpMessage: z.string().max(4000).optional(),
});

export const decisionCategorySchema = z.enum(DECISION_CATEGORIES);
export const decisionStatusSchema = z.enum(DECISION_STATUSES);

export const decisionCreateSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().min(3).max(200),
  context: z.string().min(3).max(4000),
  decision: z.string().min(3).max(4000),
  rationale: z.string().min(3).max(4000),
  alternatives: z.array(z.string().max(500)).max(20).default([]),
  consequences: z.array(z.string().max(500)).max(20).default([]),
  affectedFiles: z.array(z.string().max(500)).max(100).default([]),
  category: decisionCategorySchema,
  status: decisionStatusSchema.default('accepted'),
  source: z.enum(['manual', 'agent', 'intent', 'chat']).default('manual'),
  projectVersion: z.string().max(60).optional(),
});

export const agentToolNameSchema = z.enum(AGENT_TOOL_NAMES);
export const agentStateSchema = z.enum(AGENT_STATES);

export const agentProposalOutputSchema = z.object({
  planSummary: z.string().min(1).max(3000),
  steps: z.array(z.string().max(400)).min(1).max(20),
  fileChanges: z
    .array(
      z.object({
        path: z.string().min(1).max(500),
        action: z.enum(['create', 'edit', 'delete']),
        content: z.string().max(200000),
        reason: z.string().min(1).max(1000),
      }),
    )
    .max(25),
  decisionConflicts: z
    .array(
      z.object({
        decisionId: z.string(),
        decisionTitle: z.string(),
        proposedChange: z.string(),
        consequences: z.array(z.string()),
        severity: z.enum(['high', 'medium']),
      }),
    )
    .max(10)
    .default([]),
  suggestedDecisions: z
    .array(
      z.object({
        title: z.string().min(3).max(200),
        context: z.string().min(3).max(2000),
        decision: z.string().min(3).max(2000),
        rationale: z.string().min(3).max(2000),
        alternatives: z.array(z.string()).max(10),
        consequences: z.array(z.string()).max(10),
        affectedFiles: z.array(z.string()).max(30),
        category: decisionCategorySchema,
      }),
    )
    .max(5)
    .default([]),
});

export const agentTurnRequestSchema = z.object({
  config: aiConfigSchema,
  prompt: z.string().min(2).max(10000),
  projectSummary: z.string().max(12000),
  fileTree: z.array(z.string().max(500)).max(500),
  currentFile: z
    .object({
      path: z.string(),
      content: z.string().max(60000),
    })
    .optional(),
  selectedCode: z.string().max(30000).optional(),
  relevantFiles: z
    .array(
      z.object({
        path: z.string(),
        content: z.string().max(50000),
      }),
    )
    .max(20),
  relatedDecisions: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        decision: z.string(),
        rationale: z.string(),
        affectedFiles: z.array(z.string()),
        status: decisionStatusSchema,
      }),
    )
    .max(20),
  intentPlanContext: z.string().max(8000).optional(),
  previousTaskContext: z.string().max(4000).optional(),
});
