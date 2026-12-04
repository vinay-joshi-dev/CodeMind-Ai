import { getLocalDb } from './dexie-db';
import { normalizeProjectPath } from '@/lib/security/path-guard';
import { detectLanguageFromPath } from '@/utils/language';
import type { Project, ProjectFile, ProjectFramework, ProjectSnapshot, ProjectSnapshotFile } from '@/types/project';
import type { DecisionMemory } from '@/types/memory';
import type { IntentPlan } from '@/types/intent';
import type { AgentTask, AgentMessage } from '@/types/agent';
import type { AppSettings } from '@/types/settings';

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  preferredProvider: 'gemini',
  preferredModel: 'gemini-3.5-flash-lite',
  ollamaBaseUrl: 'http://localhost:11434',
  localByokKeys: {},
  editor: {
    fontSize: 13,
    tabSize: 2,
    minimap: true,
    wordWrap: 'off',
    lineNumbers: 'on',
    autoSave: true,
    formatOnSave: false,
  },
  privacy: {
    allowCloudSync: false,
    sendSelectedCodeOnlyWhenAvailable: true,
  },
  updatedAt: Date.now(),
};

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export const localProjectRepo = {
  async list(): Promise<Project[]> {
    const db = getLocalDb();
    return db.projects.orderBy('lastOpenedAt').reverse().toArray();
  },

  async getById(id: string): Promise<Project | undefined> {
    const db = getLocalDb();
    return db.projects.get(id);
  },

  async create(input: {
    name: string;
    description?: string;
    framework?: ProjectFramework;
    files?: Array<{ path: string; content: string }>;
  }): Promise<Project> {
    const db = getLocalDb();
    const now = Date.now();
    const project: Project = {
      id: createId('proj'),
      name: input.name.trim() || 'Untitled Project',
      description: input.description?.trim() ?? '',
      framework: input.framework ?? 'unknown',
      source: 'local',
      createdAt: now,
      updatedAt: now,
      lastOpenedAt: now,
      settings: {
        defaultLanguage: 'typescript',
        autoSave: true,
        tabSize: 2,
      },
    };

    await db.transaction(
      'rw',
      [db.projects, db.files],
      async () => {
        await db.projects.put(project);
        if (input.files && input.files.length > 0) {
          const fileRecords: ProjectFile[] = input.files.map((f) => {
            const safePath = normalizeProjectPath(f.path);
            return {
              id: createId('file'),
              projectId: project.id,
              path: safePath,
              name: safePath.split('/').pop() ?? safePath,
              content: f.content,
              language: detectLanguageFromPath(safePath),
              size: new TextEncoder().encode(f.content).length,
              version: 1,
              updatedAt: now,
            };
          });
          await db.files.bulkPut(fileRecords);
        }
      },
    );

    return project;
  },

  async update(id: string, patch: Partial<Project>): Promise<void> {
    const db = getLocalDb();
    await db.projects.update(id, { ...patch, updatedAt: Date.now() });
  },

  async touchOpened(id: string): Promise<void> {
    const db = getLocalDb();
    await db.projects.update(id, { lastOpenedAt: Date.now() });
  },

  async delete(id: string): Promise<void> {
    const db = getLocalDb();
    await db.transaction(
      'rw',
      [
        db.projects,
        db.files,
        db.decisionMemories,
        db.intentPlans,
        db.agentTasks,
        db.agentMessages,
        db.snapshots,
      ],
      async () => {
        await db.projects.delete(id);
        await db.files.where('projectId').equals(id).delete();
        await db.decisionMemories.where('projectId').equals(id).delete();
        await db.intentPlans.where('projectId').equals(id).delete();
        await db.agentTasks.where('projectId').equals(id).delete();
        await db.agentMessages.where('projectId').equals(id).delete();
        await db.snapshots.where('projectId').equals(id).delete();
      },
    );
  },
};

export const localFileRepo = {
  async listByProject(projectId: string): Promise<ProjectFile[]> {
    const db = getLocalDb();
    const files = await db.files.where('projectId').equals(projectId).toArray();
    return files.sort((a, b) => a.path.localeCompare(b.path));
  },

  async getByPath(projectId: string, rawPath: string): Promise<ProjectFile | undefined> {
    const safePath = normalizeProjectPath(rawPath);
    const db = getLocalDb();
    return db.files.where('[projectId+path]').equals([projectId, safePath]).first();
  },

  async upsert(projectId: string, rawPath: string, content: string): Promise<ProjectFile> {
    const safePath = normalizeProjectPath(rawPath);
    const db = getLocalDb();
    const existing = await db.files.where('[projectId+path]').equals([projectId, safePath]).first();
    const now = Date.now();
    const file: ProjectFile = {
      id: existing?.id ?? createId('file'),
      projectId,
      path: safePath,
      name: safePath.split('/').pop() ?? safePath,
      content,
      language: detectLanguageFromPath(safePath),
      size: new TextEncoder().encode(content).length,
      version: (existing?.version ?? 0) + 1,
      updatedAt: now,
    };
    await db.files.put(file);
    await db.projects.update(projectId, { updatedAt: now });
    return file;
  },

  async rename(projectId: string, oldRawPath: string, newRawPath: string): Promise<ProjectFile | undefined> {
    const oldPath = normalizeProjectPath(oldRawPath);
    const newPath = normalizeProjectPath(newRawPath);
    const db = getLocalDb();
    const existing = await db.files.where('[projectId+path]').equals([projectId, oldPath]).first();
    if (!existing) return undefined;

    const now = Date.now();
    const updated: ProjectFile = {
      ...existing,
      path: newPath,
      name: newPath.split('/').pop() ?? newPath,
      language: detectLanguageFromPath(newPath),
      version: existing.version + 1,
      updatedAt: now,
    };
    await db.files.put(updated);
    await db.projects.update(projectId, { updatedAt: now });
    return updated;
  },

  async deleteByPath(projectId: string, rawPath: string): Promise<void> {
    const safePath = normalizeProjectPath(rawPath);
    const db = getLocalDb();
    await db.files.where('[projectId+path]').equals([projectId, safePath]).delete();
    await db.projects.update(projectId, { updatedAt: Date.now() });
  },

  async deleteFolder(projectId: string, folderPath: string): Promise<void> {
    const safeFolder = normalizeProjectPath(folderPath);
    const db = getLocalDb();
    const all = await db.files.where('projectId').equals(projectId).toArray();
    const ids = all
      .filter((f) => f.path === safeFolder || f.path.startsWith(`${safeFolder}/`))
      .map((f) => f.id);
    if (ids.length > 0) {
      await db.files.bulkDelete(ids);
      await db.projects.update(projectId, { updatedAt: Date.now() });
    }
  },
};

export const localSnapshotRepo = {
  async listByProject(projectId: string): Promise<ProjectSnapshot[]> {
    const db = getLocalDb();
    const items = await db.snapshots.where('projectId').equals(projectId).toArray();
    return items.sort((a, b) => b.createdAt - a.createdAt);
  },

  async createFromCurrentFiles(
    projectId: string,
    label: string,
    source: ProjectSnapshot['source'],
    taskId?: string,
  ): Promise<ProjectSnapshot> {
    const db = getLocalDb();
    const files = await localFileRepo.listByProject(projectId);
    const snapshotFiles: ProjectSnapshotFile[] = files.map((f) => ({
      path: f.path,
      content: f.content,
      language: f.language,
    }));
    const snapshot: ProjectSnapshot = {
      id: createId('snap'),
      projectId,
      label,
      source,
      taskId,
      files: snapshotFiles,
      createdAt: Date.now(),
    };
    await db.snapshots.put(snapshot);
    return snapshot;
  },

  async restore(snapshotId: string): Promise<ProjectFile[]> {
    const db = getLocalDb();
    const snapshot = await db.snapshots.get(snapshotId);
    if (!snapshot) {
      throw new Error('Snapshot not found');
    }
    const now = Date.now();
    const restored: ProjectFile[] = snapshot.files.map((sf) => {
      const safePath = normalizeProjectPath(sf.path);
      return {
        id: createId('file'),
        projectId: snapshot.projectId,
        path: safePath,
        name: safePath.split('/').pop() ?? safePath,
        content: sf.content,
        language: sf.language || detectLanguageFromPath(safePath),
        size: new TextEncoder().encode(sf.content).length,
        version: 1,
        updatedAt: now,
      };
    });

    await db.transaction('rw', [db.files, db.projects], async () => {
      await db.files.where('projectId').equals(snapshot.projectId).delete();
      if (restored.length > 0) {
        await db.files.bulkPut(restored);
      }
      await db.projects.update(snapshot.projectId, { updatedAt: now });
    });

    return restored;
  },
};

export const localMemoryRepo = {
  async listByProject(projectId: string): Promise<DecisionMemory[]> {
    const db = getLocalDb();
    const items = await db.decisionMemories.where('projectId').equals(projectId).toArray();
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  },

  async upsert(memory: DecisionMemory): Promise<DecisionMemory> {
    const db = getLocalDb();
    await db.decisionMemories.put(memory);
    return memory;
  },

  async delete(id: string): Promise<void> {
    const db = getLocalDb();
    await db.decisionMemories.delete(id);
  },
};

export const localIntentRepo = {
  async listByProject(projectId: string): Promise<IntentPlan[]> {
    const db = getLocalDb();
    const items = await db.intentPlans.where('projectId').equals(projectId).toArray();
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  },

  async upsert(plan: IntentPlan): Promise<IntentPlan> {
    const db = getLocalDb();
    await db.intentPlans.put(plan);
    return plan;
  },

  async delete(id: string): Promise<void> {
    const db = getLocalDb();
    await db.intentPlans.delete(id);
  },
};

export const localAgentRepo = {
  async listTasks(projectId: string): Promise<AgentTask[]> {
    const db = getLocalDb();
    const items = await db.agentTasks.where('projectId').equals(projectId).toArray();
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  },

  async upsertTask(task: AgentTask): Promise<AgentTask> {
    const db = getLocalDb();
    await db.agentTasks.put(task);
    return task;
  },

  async listMessages(projectId: string): Promise<AgentMessage[]> {
    const db = getLocalDb();
    const items = await db.agentMessages.where('projectId').equals(projectId).toArray();
    return items.sort((a, b) => a.createdAt - b.createdAt);
  },

  async addMessage(msg: AgentMessage): Promise<AgentMessage> {
    const db = getLocalDb();
    await db.agentMessages.put(msg);
    return msg;
  },

  async clearMessages(projectId: string): Promise<void> {
    const db = getLocalDb();
    await db.agentMessages.where('projectId').equals(projectId).delete();
  },
};

const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
]);

export const localSettingsRepo = {
  async get(): Promise<AppSettings> {
    const db = getLocalDb();
    const found = await db.settings.get('default');
    if (found) {
      if (
        found.preferredProvider === 'gemini' &&
        DEPRECATED_GEMINI_MODELS.has(found.preferredModel)
      ) {
        const migrated: AppSettings = {
          ...found,
          preferredModel: 'gemini-3.5-flash-lite',
          updatedAt: Date.now(),
        };
        await db.settings.put(migrated);
        return migrated;
      }
      return found;
    }
    await db.settings.put(DEFAULT_SETTINGS);
    return DEFAULT_SETTINGS;
  },

  async save(patch: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.get();
    const merged: AppSettings = {
      ...current,
      ...patch,
      editor: {
        ...current.editor,
        ...(patch.editor ?? {}),
      },
      privacy: {
        ...current.privacy,
        ...(patch.privacy ?? {}),
      },
      localByokKeys: {
        ...current.localByokKeys,
        ...(patch.localByokKeys ?? {}),
      },
      id: 'default',
      updatedAt: Date.now(),
    };
    const db = getLocalDb();
    await db.settings.put(merged);
    return merged;
  },
};
