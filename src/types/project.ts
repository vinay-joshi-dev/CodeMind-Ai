export type ProjectSource = 'local' | 'cloud';

export type ProjectFramework =
  | 'nextjs'
  | 'react'
  | 'vite'
  | 'node'
  | 'python'
  | 'html-css-js'
  | 'unknown';

export interface Project {
  id: string;
  name: string;
  description: string;
  framework: ProjectFramework;
  source: ProjectSource;
  cloudId?: string;
  ownerId?: string;
  lastSyncedAt?: number;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number;
  settings: {
    defaultLanguage: string;
    autoSave: boolean;
    tabSize: number;
  };
}

export interface ProjectFile {
  id: string;
  projectId: string;
  path: string; // normalized POSIX-style relative path, e.g. "src/app/page.tsx"
  name: string;
  content: string;
  language: string;
  isDirectory?: boolean;
  size: number;
  version: number;
  updatedAt: number;
}

export interface FileImportExportInfo {
  path: string;
  imports: string[];
  exports: string[];
  symbols: string[];
}

export interface ProjectIndex {
  projectId: string;
  indexedAt: number;
  totalFiles: number;
  totalSize: number;
  languages: Record<string, number>;
  frameworks: ProjectFramework[];
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  configFiles: string[];
  fileTree: string[];
  importGraph: Record<string, FileImportExportInfo>;
  summary: string;
}

export interface ProjectSnapshotFile {
  path: string;
  content: string;
  language: string;
}

export interface ProjectSnapshot {
  id: string;
  projectId: string;
  label: string;
  source: 'manual' | 'agent' | 'undo' | 'import';
  taskId?: string;
  files: ProjectSnapshotFile[];
  createdAt: number;
}

export type ProjectTemplateId = 'nextjs-starter' | 'react-vite' | 'node-api' | 'blank-ts';
