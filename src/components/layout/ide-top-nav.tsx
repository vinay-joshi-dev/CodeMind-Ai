'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import {
  Cloud,
  Command,
  Download,
  FolderGit2,
  PanelBottom,
  PanelRight,
  Settings,
  User,
} from 'lucide-react';
import { BrandLogo } from './brand-logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useProjectStore } from '@/stores/project-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useUIStore } from '@/stores/ui-store';
import { createProjectZipBlob } from '@/features/project/zip-service';
import { localIntentRepo, localMemoryRepo } from '@/lib/storage/local-repositories';

export function IdeTopNav() {
  const { data: session } = useSession();
  const activeProject = useProjectStore((s) => s.activeProject);
  const files = useProjectStore((s) => s.files);
  const saveStatus = useProjectStore((s) => s.saveStatus);
  const isIndexing = useProjectStore((s) => s.isIndexing);
  const projectIndex = useProjectStore((s) => s.projectIndex);

  const settings = useSettingsStore((s) => s.settings);
  const setCommandPaletteOpen = useUIStore((s) => s.setCommandPaletteOpen);
  const toggleRightPanel = useUIStore((s) => s.toggleRightPanel);
  const toggleBottomPanel = useUIStore((s) => s.toggleBottomPanel);
  const appendLog = useUIStore((s) => s.appendLog);

  const [syncing, setSyncing] = React.useState(false);

  // Detect real git metadata only if a .git/HEAD file actually exists in project files
  const gitHeadFile = files.find((f) => f.path === '.git/HEAD');
  const detectedGitBranch = React.useMemo(() => {
    if (!gitHeadFile) return null;
    const match = gitHeadFile.content.match(/ref:\s*refs\/heads\/(.+)/);
    return match?.[1]?.trim() || 'detached';
  }, [gitHeadFile]);

  async function handleExportZip() {
    if (!activeProject) return;
    const blob = await createProjectZipBlob(activeProject.name, files);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProject.name.replace(/\s+/g, '-').toLowerCase()}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCloudSync() {
    if (!activeProject || !session?.user) return;
    setSyncing(true);
    try {
      const [memories, intentPlans] = await Promise.all([
        localMemoryRepo.listByProject(activeProject.id),
        localIntentRepo.listByProject(activeProject.id),
      ]);
      const res = await fetch(`/api/projects/${activeProject.id}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: activeProject.name,
          description: activeProject.description,
          framework: activeProject.framework,
          files: files.map((f) => ({
            path: f.path,
            language: f.language,
            size: f.size,
            version: f.version,
            content: f.content,
          })),
          memories,
          intentPlans,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        appendLog('output', err.error || 'Cloud sync unavailable.', 'warn');
      } else {
        appendLog('output', `Synced "${activeProject.name}" metadata to cloud.`, 'success');
      }
    } finally {
      setSyncing(false);
    }
  }

  return (
    <header className="flex h-10 shrink-0 items-center justify-between border-b border-border bg-surface px-3">
      <div className="flex items-center gap-3">
        <BrandLogo href="/dashboard" />
        <span className="text-border">|</span>
        <Link
          href="/dashboard"
          className="text-xs font-medium text-foreground hover:text-accent"
          title="Switch project"
        >
          {activeProject ? activeProject.name : 'No Project'}
        </Link>

        {activeProject && (
          <Badge
            variant={
              saveStatus === 'saved'
                ? 'success'
                : saveStatus === 'saving'
                  ? 'accent'
                  : 'warning'
            }
          >
            {saveStatus === 'saved'
              ? 'Saved'
              : saveStatus === 'saving'
                ? 'Saving...'
                : 'Unsaved'}
          </Badge>
        )}

        <Badge variant="muted" className="hidden sm:inline-flex">
          <FolderGit2 className="h-3 w-3" />
          {detectedGitBranch ? `git:${detectedGitBranch}` : 'Local Workspace (No .git)'}
        </Badge>

        {projectIndex && (
          <span className="hidden text-2xs text-foreground-subtle lg:inline">
            {isIndexing ? 'Indexing...' : `Indexed ${projectIndex.totalFiles} files`}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <Button
          variant="ghost"
          size="xs"
          onClick={() => setCommandPaletteOpen(true)}
          title="Command Palette (Ctrl+K)"
        >
          <Command className="h-3 w-3" />
          <span className="hidden md:inline">Palette</span>
          <kbd className="hidden rounded border border-border px-1 text-[10px] text-foreground-muted md:inline">
            ⌘K
          </kbd>
        </Button>

        <Link
          href="/settings"
          className="hidden items-center gap-1 rounded border border-border bg-background px-2 py-1 text-2xs text-foreground-muted hover:border-border-strong hover:text-foreground sm:inline-flex"
          title="Active AI provider and model"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-status-success" />
          <span className="uppercase">{settings.preferredProvider}</span>
          <span className="text-foreground-subtle">/</span>
          <span className="max-w-[140px] truncate font-mono">{settings.preferredModel}</span>
        </Link>

        {activeProject && (
          <Button variant="ghost" size="xs" onClick={handleExportZip} title="Export project ZIP">
            <Download className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">ZIP</span>
          </Button>
        )}

        {session?.user && activeProject && (
          <Button
            variant="ghost"
            size="xs"
            onClick={handleCloudSync}
            disabled={syncing}
            title="Sync project to MongoDB Atlas"
          >
            <Cloud className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">{syncing ? 'Syncing...' : 'Sync'}</span>
          </Button>
        )}

        <Button
          variant="ghost"
          size="icon"
          onClick={() => toggleBottomPanel()}
          title="Toggle bottom panel"
          aria-label="Toggle bottom panel"
        >
          <PanelBottom className="h-3.5 w-3.5" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => toggleRightPanel()}
          title="Toggle AI panel"
          aria-label="Toggle AI panel"
        >
          <PanelRight className="h-3.5 w-3.5" />
        </Button>

        <Link
          href="/settings"
          className="inline-flex h-7 w-7 items-center justify-center rounded text-foreground-muted hover:bg-surface-hover hover:text-foreground"
          title="Settings"
          aria-label="Settings"
        >
          <Settings className="h-3.5 w-3.5" />
        </Link>

        <Link
          href={session?.user ? '/settings' : '/login'}
          className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-2xs text-foreground-muted hover:bg-surface-hover hover:text-foreground"
        >
          <User className="h-3 w-3" />
          <span className="hidden sm:inline">
            {session?.user?.name || session?.user?.email || 'Guest'}
          </span>
        </Link>
      </div>
    </header>
  );
}
