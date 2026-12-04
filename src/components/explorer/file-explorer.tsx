'use client';

import * as React from 'react';
import {
  ChevronDown,
  ChevronRight,
  Edit3,
  FileCode2,
  FilePlus,
  Folder,
  FolderOpen,
  FolderPlus,
  Search,
  Trash2,
} from 'lucide-react';
import { useProjectStore } from '@/stores/project-store';
import { useEditorStore } from '@/stores/editor-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/utils/cn';
import type { ProjectFile } from '@/types/project';

interface TreeNode {
  name: string;
  path: string;
  isDir: boolean;
  children: TreeNode[];
  file?: ProjectFile;
}

function buildFileTree(files: ProjectFile[]): TreeNode[] {
  const root: TreeNode[] = [];

  for (const file of files) {
    const parts = file.path.split('/');
    let currentList = root;
    let currentPath = '';

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]!;
      currentPath = currentPath ? `${currentPath}/${part}` : part;
      const isLast = i === parts.length - 1;

      let existing = currentList.find((n) => n.name === part && n.isDir === !isLast);
      if (!existing) {
        existing = {
          name: part,
          path: currentPath,
          isDir: !isLast,
          children: [],
          file: isLast ? file : undefined,
        };
        currentList.push(existing);
      }
      currentList = existing.children;
    }
  }

  const sortNodes = (nodes: TreeNode[]): TreeNode[] => {
    return nodes
      .sort((a, b) => {
        if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .map((n) => ({ ...n, children: sortNodes(n.children) }));
  };

  return sortNodes(root);
}

export function FileExplorer() {
  const files = useProjectStore((s) => s.files);
  const activeProject = useProjectStore((s) => s.activeProject);
  const upsertFile = useProjectStore((s) => s.upsertFile);
  const renameFile = useProjectStore((s) => s.renameFile);
  const deleteFile = useProjectStore((s) => s.deleteFile);
  const deleteFolder = useProjectStore((s) => s.deleteFolder);

  const activeFilePath = useEditorStore((s) => s.activeFilePath);
  const openFile = useEditorStore((s) => s.openFile);
  const closeTab = useEditorStore((s) => s.closeTab);
  const renameTabPath = useEditorStore((s) => s.renameTabPath);

  const [expandedDirs, setExpandedDirs] = React.useState<Record<string, boolean>>({
    src: true,
    'src/components': true,
    'src/app': true,
  });
  const [creatingMode, setCreatingMode] = React.useState<'file' | 'folder' | null>(null);
  const [newPathInput, setNewPathInput] = React.useState('');
  const [renamingPath, setRenamingPath] = React.useState<string | null>(null);
  const [renameValue, setRenameValue] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const tree = React.useMemo(() => buildFileTree(files), [files]);

  function toggleDir(dirPath: string) {
    setExpandedDirs((prev) => ({ ...prev, [dirPath]: !prev[dirPath] }));
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = newPathInput.trim();
    if (!trimmed) return;
    try {
      const targetPath =
        creatingMode === 'folder' ? `${trimmed.replace(/\/+$/, '')}/.gitkeep` : trimmed;
      await upsertFile(targetPath, '');
      if (creatingMode === 'file') {
        openFile(targetPath);
      } else {
        setExpandedDirs((prev) => ({ ...prev, [trimmed.replace(/\/+$/, '')]: true }));
      }
      setCreatingMode(null);
      setNewPathInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid path');
    }
  }

  async function handleRenameSubmit(oldPath: string) {
    const trimmed = renameValue.trim();
    if (!trimmed || trimmed === oldPath) {
      setRenamingPath(null);
      return;
    }
    try {
      await renameFile(oldPath, trimmed);
      renameTabPath(oldPath, trimmed);
      setRenamingPath(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Rename failed');
    }
  }

  async function handleDeleteFile(path: string) {
    await deleteFile(path);
    closeTab(path);
  }

  function renderNode(node: TreeNode, depth: number) {
    if (node.isDir) {
      const isOpen = expandedDirs[node.path] ?? depth === 0;
      return (
        <div key={`dir:${node.path}`}>
          <div
            className="group flex cursor-pointer items-center justify-between rounded px-1.5 py-1 text-xs text-foreground-muted hover:bg-surface-hover hover:text-foreground"
            style={{ paddingLeft: `${depth * 12 + 6}px` }}
            onClick={() => toggleDir(node.path)}
          >
            <span className="flex items-center gap-1.5 truncate">
              {isOpen ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              )}
              {isOpen ? (
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-accent" />
              ) : (
                <Folder className="h-3.5 w-3.5 shrink-0 text-foreground-subtle" />
              )}
              <span className="truncate">{node.name}</span>
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void deleteFolder(node.path);
              }}
              className="hidden rounded p-0.5 text-foreground-subtle hover:text-status-error group-hover:inline-flex"
              title={`Delete folder ${node.path}`}
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
          {isOpen && node.children.map((child) => renderNode(child, depth + 1))}
        </div>
      );
    }

    const isSelected = activeFilePath === node.path;
    const isRenaming = renamingPath === node.path;

    return (
      <div
        key={`file:${node.path}`}
        className={cn(
          'group flex cursor-pointer items-center justify-between rounded px-1.5 py-1 text-xs',
          isSelected
            ? 'bg-accent/15 text-foreground'
            : 'text-foreground-muted hover:bg-surface-hover hover:text-foreground',
        )}
        style={{ paddingLeft: `${depth * 12 + 20}px` }}
        onClick={() => openFile(node.path)}
      >
        {isRenaming ? (
          <input
            autoFocus
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onBlur={() => void handleRenameSubmit(node.path)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleRenameSubmit(node.path);
              if (e.key === 'Escape') setRenamingPath(null);
            }}
            onClick={(e) => e.stopPropagation()}
            className="h-5 w-full rounded border border-accent bg-background px-1 font-mono text-[11px] text-foreground focus:outline-none"
          />
        ) : (
          <>
            <span className="flex items-center gap-1.5 truncate">
              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-foreground-subtle" />
              <span className="truncate font-mono text-[11px]">{node.name}</span>
            </span>
            <span className="hidden items-center gap-0.5 group-hover:flex">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setRenamingPath(node.path);
                  setRenameValue(node.path);
                }}
                className="rounded p-0.5 text-foreground-subtle hover:text-foreground"
                title="Rename file"
              >
                <Edit3 className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleDeleteFile(node.path);
                }}
                className="rounded p-0.5 text-foreground-subtle hover:text-status-error"
                title="Delete file"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </span>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <span className="text-2xs font-semibold uppercase tracking-wider text-foreground-muted">
          Explorer
        </span>
        {activeProject && (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={() => {
                setCreatingMode('file');
                setNewPathInput('');
              }}
              title="New File"
              aria-label="New File"
            >
              <FilePlus className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={() => {
                setCreatingMode('folder');
                setNewPathInput('');
              }}
              title="New Folder"
              aria-label="New Folder"
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </div>

      {creatingMode && (
        <form onSubmit={handleCreateSubmit} className="border-b border-border p-2">
          <Input
            autoFocus
            value={newPathInput}
            onChange={(e) => setNewPathInput(e.target.value)}
            placeholder={
              creatingMode === 'file' ? 'src/utils/helper.ts' : 'src/components/auth'
            }
            className="h-7 font-mono text-[11px]"
          />
          {errorMsg && <p className="mt-1 text-2xs text-status-error">{errorMsg}</p>}
          <div className="mt-1.5 flex justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => setCreatingMode(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="xs">
              Create
            </Button>
          </div>
        </form>
      )}

      <div className="flex-1 overflow-y-auto p-1.5">
        {tree.length === 0 ? (
          <div className="px-2 py-6 text-center text-xs text-foreground-subtle">
            No files in workspace. Create a file or open a project from Dashboard.
          </div>
        ) : (
          tree.map((node) => renderNode(node, 0))
        )}
      </div>
    </div>
  );
}

export function ProjectSearchPanel() {
  const files = useProjectStore((s) => s.files);
  const openFile = useEditorStore((s) => s.openFile);
  const [query, setQuery] = React.useState('');

  const results = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: Array<{ path: string; line: number; text: string }> = [];
    for (const file of files) {
      const lines = file.content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i] ?? '';
        if (line.toLowerCase().includes(q)) {
          hits.push({ path: file.path, line: i + 1, text: line.trim() });
          if (hits.length >= 100) return hits;
        }
      }
    }
    return hits;
  }, [files, query]);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border px-3 py-2">
        <span className="text-2xs font-semibold uppercase tracking-wider text-foreground-muted">
          Search Project
        </span>
      </div>
      <div className="border-b border-border p-2">
        <div className="relative">
          <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-foreground-subtle" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search across files..."
            className="h-7 pl-7 text-xs"
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-1.5">
        {query.trim().length < 2 ? (
          <p className="px-2 py-4 text-xs text-foreground-subtle">
            Type at least 2 characters to search project files.
          </p>
        ) : results.length === 0 ? (
          <p className="px-2 py-4 text-xs text-foreground-subtle">No matches found.</p>
        ) : (
          results.map((hit, idx) => (
            <button
              key={`${hit.path}:${hit.line}:${idx}`}
              type="button"
              onClick={() => openFile(hit.path)}
              className="mb-1 block w-full rounded px-2 py-1.5 text-left hover:bg-surface-hover"
            >
              <div className="flex items-center justify-between font-mono text-[11px] text-accent">
                <span className="truncate">{hit.path}</span>
                <span className="ml-2 shrink-0 text-foreground-subtle">:{hit.line}</span>
              </div>
              <div className="truncate font-mono text-[11px] text-foreground-muted">
                {hit.text}
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
