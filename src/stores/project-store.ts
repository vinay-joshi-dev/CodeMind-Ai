import { create } from 'zustand';
import type { Project, ProjectFile, ProjectIndex, ProjectSnapshot, ProjectTemplateId } from '@/types/project';
import {
  localFileRepo,
  localMemoryRepo,
  localProjectRepo,
  localSnapshotRepo,
  createId,
} from '@/lib/storage/local-repositories';
import { PROJECT_TEMPLATES } from '@/features/project/templates';
import { buildProjectIndex } from '@/features/project/indexer';
import { normalizeProjectPath } from '@/lib/security/path-guard';

interface ProjectState {
  projects: Project[];
  activeProject: Project | null;
  files: ProjectFile[];
  projectIndex: ProjectIndex | null;
  snapshots: ProjectSnapshot[];
  isLoading: boolean;
  isIndexing: boolean;
  saveStatus: 'saved' | 'saving' | 'unsaved';

  loadProjects: () => Promise<Project[]>;
  openProject: (projectId: string) => Promise<void>;
  createProjectFromTemplate: (name: string, templateId: ProjectTemplateId, description?: string) => Promise<Project>;
  createProjectFromFiles: (
    name: string,
    files: Array<{ path: string; content: string }>,
    description?: string,
  ) => Promise<Project>;
  renameProject: (projectId: string, name: string) => Promise<void>;
  deleteProject: (projectId: string) => Promise<void>;
  upsertFile: (path: string, content: string) => Promise<ProjectFile>;
  renameFile: (oldPath: string, newPath: string) => Promise<void>;
  deleteFile: (path: string) => Promise<void>;
  deleteFolder: (folderPath: string) => Promise<void>;
  reindexActiveProject: () => void;
  createSnapshot: (label: string, source: ProjectSnapshot['source'], taskId?: string) => Promise<ProjectSnapshot | null>;
  restoreSnapshot: (snapshotId: string) => Promise<void>;
  setSaveStatus: (status: 'saved' | 'saving' | 'unsaved') => void;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  activeProject: null,
  files: [],
  projectIndex: null,
  snapshots: [],
  isLoading: false,
  isIndexing: false,
  saveStatus: 'saved',

  async loadProjects() {
    set({ isLoading: true });
    try {
      const projects = await localProjectRepo.list();
      set({ projects, isLoading: false });
      return projects;
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  async openProject(projectId: string) {
    set({ isLoading: true, isIndexing: true });
    try {
      const project = await localProjectRepo.getById(projectId);
      if (!project) {
        set({ activeProject: null, files: [], projectIndex: null, snapshots: [], isLoading: false, isIndexing: false });
        return;
      }
      await localProjectRepo.touchOpened(projectId);
      const [files, snapshots, projects] = await Promise.all([
        localFileRepo.listByProject(projectId),
        localSnapshotRepo.listByProject(projectId),
        localProjectRepo.list(),
      ]);
      const index = buildProjectIndex(projectId, files);
      set({
        projects,
        activeProject: project,
        files,
        projectIndex: index,
        snapshots,
        isLoading: false,
        isIndexing: false,
        saveStatus: 'saved',
      });
    } catch (error) {
      set({ isLoading: false, isIndexing: false });
      throw error;
    }
  },

  async createProjectFromTemplate(name: string, templateId: ProjectTemplateId, description?: string) {
    const template = PROJECT_TEMPLATES.find((t) => t.id === templateId) ?? PROJECT_TEMPLATES[0]!;
    const project = await localProjectRepo.create({
      name: name.trim() || template.name,
      description: description ?? template.description,
      framework: template.framework,
      files: template.files,
    });

    if (template.starterDecisions && template.starterDecisions.length > 0) {
      const now = Date.now();
      for (const dec of template.starterDecisions) {
        await localMemoryRepo.upsert({
          id: createId('mem'),
          projectId: project.id,
          title: dec.title,
          context: dec.context,
          decision: dec.decision,
          rationale: dec.rationale,
          alternatives: dec.alternatives,
          consequences: dec.consequences,
          affectedFiles: dec.affectedFiles,
          category: dec.category,
          status: 'accepted',
          source: 'manual',
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    await get().openProject(project.id);
    return project;
  },

  async createProjectFromFiles(name, importedFiles, description) {
    const project = await localProjectRepo.create({
      name,
      description: description ?? 'Imported project workspace',
      files: importedFiles,
    });
    await localSnapshotRepo.createFromCurrentFiles(project.id, 'Initial import', 'import');
    await get().openProject(project.id);
    return project;
  },

  async renameProject(projectId: string, name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    await localProjectRepo.update(projectId, { name: trimmed });
    const projects = await localProjectRepo.list();
    const active = get().activeProject;
    set({
      projects,
      activeProject: active?.id === projectId ? { ...active, name: trimmed, updatedAt: Date.now() } : active,
    });
  },

  async deleteProject(projectId: string) {
    await localProjectRepo.delete(projectId);
    const projects = await localProjectRepo.list();
    const active = get().activeProject;
    if (active?.id === projectId) {
      set({ projects, activeProject: null, files: [], projectIndex: null, snapshots: [] });
    } else {
      set({ projects });
    }
  },

  async upsertFile(rawPath: string, content: string) {
    const active = get().activeProject;
    if (!active) throw new Error('No active project');
    const safePath = normalizeProjectPath(rawPath);
    set({ saveStatus: 'saving' });
    const updatedFile = await localFileRepo.upsert(active.id, safePath, content);
    const files = await localFileRepo.listByProject(active.id);
    const projectIndex = buildProjectIndex(active.id, files);
    set({ files, projectIndex, saveStatus: 'saved' });
    return updatedFile;
  },

  async renameFile(oldPath: string, newPath: string) {
    const active = get().activeProject;
    if (!active) return;
    await localFileRepo.rename(active.id, oldPath, newPath);
    const files = await localFileRepo.listByProject(active.id);
    const projectIndex = buildProjectIndex(active.id, files);
    set({ files, projectIndex });
  },

  async deleteFile(path: string) {
    const active = get().activeProject;
    if (!active) return;
    await localFileRepo.deleteByPath(active.id, path);
    const files = await localFileRepo.listByProject(active.id);
    const projectIndex = buildProjectIndex(active.id, files);
    set({ files, projectIndex });
  },

  async deleteFolder(folderPath: string) {
    const active = get().activeProject;
    if (!active) return;
    await localFileRepo.deleteFolder(active.id, folderPath);
    const files = await localFileRepo.listByProject(active.id);
    const projectIndex = buildProjectIndex(active.id, files);
    set({ files, projectIndex });
  },

  reindexActiveProject() {
    const active = get().activeProject;
    if (!active) return;
    set({ isIndexing: true });
    const projectIndex = buildProjectIndex(active.id, get().files);
    set({ projectIndex, isIndexing: false });
  },

  async createSnapshot(label, source, taskId) {
    const active = get().activeProject;
    if (!active) return null;
    const snap = await localSnapshotRepo.createFromCurrentFiles(active.id, label, source, taskId);
    const snapshots = await localSnapshotRepo.listByProject(active.id);
    set({ snapshots });
    return snap;
  },

  async restoreSnapshot(snapshotId: string) {
    const active = get().activeProject;
    if (!active) return;
    await localSnapshotRepo.createFromCurrentFiles(active.id, 'Before snapshot restore', 'undo');
    const files = await localSnapshotRepo.restore(snapshotId);
    const projectIndex = buildProjectIndex(active.id, files);
    const snapshots = await localSnapshotRepo.listByProject(active.id);
    set({ files, projectIndex, snapshots, saveStatus: 'saved' });
  },

  setSaveStatus(saveStatus) {
    set({ saveStatus });
  },
}));
