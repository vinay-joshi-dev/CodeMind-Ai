import Dexie, { type Table } from 'dexie';
import type { Project, ProjectFile, ProjectSnapshot } from '@/types/project';
import type { DecisionMemory } from '@/types/memory';
import type { IntentPlan } from '@/types/intent';
import type { AgentTask, AgentMessage } from '@/types/agent';
import type { AppSettings } from '@/types/settings';

export class CodeMindDexieDB extends Dexie {
  projects!: Table<Project, string>;
  files!: Table<ProjectFile, string>;
  decisionMemories!: Table<DecisionMemory, string>;
  intentPlans!: Table<IntentPlan, string>;
  agentTasks!: Table<AgentTask, string>;
  agentMessages!: Table<AgentMessage, string>;
  snapshots!: Table<ProjectSnapshot, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('CodeMindAI_LocalDB');

    this.version(1).stores({
      projects: 'id, name, source, updatedAt, lastOpenedAt',
      files: 'id, projectId, path, [projectId+path], updatedAt',
      decisionMemories: 'id, projectId, category, status, updatedAt',
      intentPlans: 'id, projectId, status, updatedAt',
      agentTasks: 'id, projectId, state, updatedAt',
      agentMessages: 'id, projectId, taskId, createdAt',
      snapshots: 'id, projectId, taskId, createdAt',
      settings: 'id',
    });
  }
}

let dbInstance: CodeMindDexieDB | null = null;

export function getLocalDb(): CodeMindDexieDB {
  if (!dbInstance) {
    dbInstance = new CodeMindDexieDB();
  }
  return dbInstance;
}
