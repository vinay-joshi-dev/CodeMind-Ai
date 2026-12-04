import type { DecisionConflict, DecisionSuggestion } from './memory';

export const AGENT_STATES = [
  'IDLE',
  'UNDERSTANDING',
  'PLANNING',
  'WAITING_FOR_APPROVAL',
  'EDITING',
  'VALIDATING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
] as const;

export type AgentState = (typeof AGENT_STATES)[number];

export const AGENT_TOOL_NAMES = [
  'list_files',
  'read_file',
  'create_file',
  'edit_file',
  'delete_file',
  'search_project',
  'get_project_structure',
  'inspect_dependencies',
  'inspect_imports',
  'get_current_file',
  'get_selected_code',
  'run_validation',
  'get_decision_memory',
  'save_decision_memory',
] as const;

export type AgentToolName = (typeof AGENT_TOOL_NAMES)[number];

export type FileProposalAction = 'create' | 'edit' | 'delete';
export type FileProposalStatus = 'pending' | 'accepted' | 'rejected';

export interface FileChangeProposal {
  id: string;
  path: string;
  action: FileProposalAction;
  originalContent: string;
  modifiedContent: string;
  baseVersion: number;
  language: string;
  reason: string;
  additions: number;
  deletions: number;
  status: FileProposalStatus;
  conflictWithUserEdit?: boolean;
}

export interface AgentActivityEntry {
  id: string;
  timestamp: number;
  state: AgentState;
  tool?: AgentToolName;
  message: string;
  detail?: string;
  status: 'info' | 'success' | 'warning' | 'error';
}

export interface ValidationCheckResult {
  passed: boolean;
  engine: 'webcontainer' | 'static-typescript';
  errors: Array<{
    file: string;
    line?: number;
    column?: number;
    message: string;
    severity: 'error' | 'warning';
  }>;
  summary: string;
}

export interface AgentTask {
  id: string;
  projectId: string;
  prompt: string;
  state: AgentState;
  planSummary: string;
  steps: string[];
  proposals: FileChangeProposal[];
  decisionConflicts: DecisionConflict[];
  suggestedDecisions: DecisionSuggestion[];
  activities: AgentActivityEntry[];
  validationResult?: ValidationCheckResult;
  snapshotIdBeforeApply?: string;
  error?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AgentMessage {
  id: string;
  projectId: string;
  taskId?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: number;
}
