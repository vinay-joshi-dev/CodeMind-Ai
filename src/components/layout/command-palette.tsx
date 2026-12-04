'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  Bot,
  Brain,
  Compass,
  Download,
  FileCode2,
  FolderOpen,
  Play,
  Search,
  Settings,
  Terminal,
} from 'lucide-react';
import { useUIStore } from '@/stores/ui-store';
import { useProjectStore } from '@/stores/project-store';
import { useEditorStore } from '@/stores/editor-store';
import { createProjectZipBlob } from '@/features/project/zip-service';

interface CommandAction {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette() {
  const router = useRouter();
  const isOpen = useUIStore((s) => s.isCommandPaletteOpen);
  const setOpen = useUIStore((s) => s.setCommandPaletteOpen);
  const setRightPanelMode = useUIStore((s) => s.setRightPanelMode);
  const toggleBottomPanel = useUIStore((s) => s.toggleBottomPanel);
  const setBottomTab = useUIStore((s) => s.setBottomTab);

  const activeProject = useProjectStore((s) => s.activeProject);
  const files = useProjectStore((s) => s.files);
  const openFile = useEditorStore((s) => s.openFile);

  const [query, setQuery] = React.useState('');

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useUIStore.getState().isCommandPaletteOpen);
      } else if (e.key === 'Escape' && useUIStore.getState().isCommandPaletteOpen) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setOpen]);

  React.useEffect(() => {
    if (isOpen) setQuery('');
  }, [isOpen]);

  const actions = React.useMemo<CommandAction[]>(() => {
    const core: CommandAction[] = [
      {
        id: 'open-assistant',
        label: 'Open AI Agent Mode',
        category: 'AI',
        icon: <Bot className="h-3.5 w-3.5 text-accent" />,
        run: () => setRightPanelMode('assistant'),
      },
      {
        id: 'open-intent',
        label: 'Open Intent Mode Planner',
        category: 'AI',
        icon: <Compass className="h-3.5 w-3.5 text-status-info" />,
        run: () => setRightPanelMode('intent'),
      },
      {
        id: 'open-explain',
        label: 'Open Explain My Code',
        category: 'AI',
        icon: <Search className="h-3.5 w-3.5 text-emerald-400" />,
        run: () => setRightPanelMode('explain'),
      },
      {
        id: 'open-memory',
        label: 'Open Decision Memory',
        category: 'Memory',
        icon: <Brain className="h-3.5 w-3.5 text-amber-400" />,
        run: () => setRightPanelMode('memory'),
      },
      {
        id: 'toggle-terminal',
        label: 'Toggle Terminal Panel',
        category: 'View',
        icon: <Terminal className="h-3.5 w-3.5" />,
        run: () => toggleBottomPanel(),
      },
      {
        id: 'open-preview',
        label: 'Open Execution Preview',
        category: 'View',
        icon: <Play className="h-3.5 w-3.5" />,
        run: () => setBottomTab('preview'),
      },
      {
        id: 'go-dashboard',
        label: 'Go to Projects Dashboard',
        category: 'Navigation',
        icon: <FolderOpen className="h-3.5 w-3.5" />,
        run: () => router.push('/dashboard'),
      },
      {
        id: 'go-settings',
        label: 'Open Settings & AI Providers',
        category: 'Navigation',
        icon: <Settings className="h-3.5 w-3.5" />,
        run: () => router.push('/settings'),
      },
    ];

    if (activeProject) {
      core.push({
        id: 'export-zip',
        label: `Export "${activeProject.name}" as ZIP`,
        category: 'Project',
        icon: <Download className="h-3.5 w-3.5" />,
        run: async () => {
          const blob = await createProjectZipBlob(activeProject.name, files);
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${activeProject.name.replace(/\s+/g, '-').toLowerCase()}.zip`;
          a.click();
          URL.revokeObjectURL(url);
        },
      });
    }

    const fileActions: CommandAction[] = files.map((file) => ({
      id: `file:${file.path}`,
      label: file.path,
      category: 'File',
      icon: <FileCode2 className="h-3.5 w-3.5 text-foreground-muted" />,
      run: () => openFile(file.path),
    }));

    return [...core, ...fileActions];
  }, [activeProject, files, openFile, router, setBottomTab, setRightPanelMode, toggleBottomPanel]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 14);
    return actions
      .filter(
        (a) =>
          a.label.toLowerCase().includes(q) || a.category.toLowerCase().includes(q),
      )
      .slice(0, 16);
  }, [actions, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-20"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-label="Command Palette"
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-md border border-border-strong bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center border-b border-border px-3">
          <Search className="mr-2 h-4 w-4 text-foreground-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search files or run a command..."
            className="h-10 w-full bg-transparent text-xs text-foreground placeholder:text-foreground-subtle focus:outline-none"
          />
          <kbd className="rounded border border-border bg-background px-1.5 py-0.5 text-2xs text-foreground-muted">
            ESC
          </kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-foreground-muted">
              No matching files or commands.
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.run();
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs text-foreground hover:bg-surface-hover"
              >
                <span className="flex items-center gap-2 truncate">
                  {item.icon}
                  <span className="truncate font-mono text-[11px]">{item.label}</span>
                </span>
                <span className="ml-3 shrink-0 rounded bg-background px-1.5 py-0.5 text-2xs text-foreground-muted">
                  {item.category}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
