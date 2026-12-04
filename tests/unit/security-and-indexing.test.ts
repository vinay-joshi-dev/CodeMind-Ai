import { describe, expect, it } from 'vitest';
import {
  UnsafePathError,
  isSecretFilePath,
  normalizeProjectPath,
  parseGitignorePatterns,
  shouldIndexFile,
} from '@/lib/security/path-guard';
import { redactSecrets } from '@/lib/security/sanitizers';
import { buildProjectIndex } from '@/features/project/indexer';
import { defaultContextRetriever } from '@/features/project/context-retriever';
import type { ProjectFile } from '@/types/project';

describe('Security path guards & secret redaction', () => {
  it('normalizes valid relative paths and rejects traversal/absolute paths', () => {
    expect(normalizeProjectPath('src\\app\\page.tsx')).toBe('src/app/page.tsx');
    expect(() => normalizeProjectPath('../etc/passwd')).toThrow(UnsafePathError);
    expect(() => normalizeProjectPath('/etc/passwd')).toThrow(UnsafePathError);
    expect(() => normalizeProjectPath('C:\\Windows\\System32')).toThrow(UnsafePathError);
    expect(() => normalizeProjectPath('src/\0file.ts')).toThrow(UnsafePathError);
  });

  it('excludes secret files, node_modules, and gitignore patterns from indexing', () => {
    const patterns = parseGitignorePatterns('*.log\ntmp/\n# comment');
    expect(isSecretFilePath('.env.local')).toBe(true);
    expect(isSecretFilePath('certs/private.pem')).toBe(true);
    expect(shouldIndexFile('.env.local', 120, patterns)).toBe(false);
    expect(shouldIndexFile('node_modules/react/index.js', 500, patterns)).toBe(false);
    expect(shouldIndexFile('debug.log', 100, patterns)).toBe(false);
    expect(shouldIndexFile('tmp/cache.json', 100, patterns)).toBe(false);
    expect(shouldIndexFile('src/App.tsx', 1200, patterns)).toBe(true);
  });

  it('redacts API keys and MongoDB connection strings', () => {
    const leaked = 'Error with key AIzaSyDummyKeyValue1234567890 and mongodb+srv://user:pass@cluster.net/db';
    const clean = redactSecrets(leaked);
    expect(clean).not.toContain('AIzaSyDummyKeyValue1234567890');
    expect(clean).not.toContain('user:pass@cluster');
    expect(clean).toContain('[REDACTED]');
  });
});

describe('Project Understanding Engine', () => {
  const sampleFiles: ProjectFile[] = [
    {
      id: '1',
      projectId: 'p1',
      path: 'package.json',
      name: 'package.json',
      content: JSON.stringify({ dependencies: { next: '15.0.0', react: '19.0.0' } }),
      language: 'json',
      size: 64,
      version: 1,
      updatedAt: 1,
    },
    {
      id: '2',
      projectId: 'p1',
      path: 'src/store/editor-store.ts',
      name: 'editor-store.ts',
      content: "import { create } from 'zustand';\nexport const useEditorStore = create(() => ({}));",
      language: 'typescript',
      size: 90,
      version: 1,
      updatedAt: 1,
    },
    {
      id: '3',
      projectId: 'p1',
      path: 'src/components/Editor.tsx',
      name: 'Editor.tsx',
      content: "import { useEditorStore } from '../store/editor-store';\nexport function Editor() { return null; }",
      language: 'typescript',
      size: 100,
      version: 1,
      updatedAt: 1,
    },
    {
      id: '4',
      projectId: 'p1',
      path: '.env.local',
      name: '.env.local',
      content: 'GEMINI_API_KEY=AIzaSecret1234567890123456',
      language: 'plaintext',
      size: 45,
      version: 1,
      updatedAt: 1,
    },
  ];

  it('indexes frameworks, dependencies, import graph, and skips .env files', () => {
    const index = buildProjectIndex('p1', sampleFiles);
    expect(index.frameworks).toContain('nextjs');
    expect(index.dependencies.next).toBe('15.0.0');
    expect(index.fileTree).not.toContain('.env.local');
    expect(index.importGraph['src/components/Editor.tsx']?.imports).toContain('../store/editor-store');
    expect(index.importGraph['src/store/editor-store.ts']?.exports).toContain('useEditorStore');
  });

  it('retrieves relevant files respecting import relationships and char limits', () => {
    const index = buildProjectIndex('p1', sampleFiles);
    const results = defaultContextRetriever.retrieve(
      'editor store state',
      sampleFiles,
      index,
      { currentFilePath: 'src/components/Editor.tsx', maxFiles: 2 },
    );
    expect(results.length).toBeLessThanOrEqual(2);
    expect(results[0]?.path).toBe('src/components/Editor.tsx');
    expect(results.some((r) => r.path === 'src/store/editor-store.ts')).toBe(true);
  });
});
