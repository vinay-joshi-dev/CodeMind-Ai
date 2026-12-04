'use client';

import * as React from 'react';
import {
  Bot,
  Brain,
  Compass,
  Files,
  History,
  Search,
  Settings,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { useUIStore } from '@/stores/ui-store';
import type { SidebarTab } from '@/types/settings';
import { useRouter } from 'next/navigation';

const ITEMS: Array<{ id: SidebarTab; label: string; icon: React.ReactNode }> = [
  { id: 'explorer', label: 'Explorer', icon: <Files className="h-4 w-4" /> },
  { id: 'search', label: 'Search', icon: <Search className="h-4 w-4" /> },
  { id: 'assistant', label: 'AI Agent', icon: <Bot className="h-4 w-4" /> },
  { id: 'intent', label: 'Intent Mode', icon: <Compass className="h-4 w-4" /> },
  { id: 'memory', label: 'Decision Memory', icon: <Brain className="h-4 w-4" /> },
  { id: 'history', label: 'Project History', icon: <History className="h-4 w-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
];

export function IdeActivityBar() {
  const router = useRouter();
  const activeTab = useUIStore((s) => s.activeSidebarTab);
  const isSidebarOpen = useUIStore((s) => s.isSidebarOpen);
  const setSidebarTab = useUIStore((s) => s.setSidebarTab);

  return (
    <aside
      className="flex w-11 shrink-0 flex-col items-center justify-between border-r border-border bg-surface py-2"
      aria-label="IDE Activity Bar"
    >
      <div className="flex flex-col items-center gap-1">
        {ITEMS.slice(0, 6).map((item) => {
          const active = isSidebarOpen && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSidebarTab(item.id)}
              title={item.label}
              aria-label={item.label}
              className={cn(
                'relative flex h-9 w-9 items-center justify-center rounded transition-colors',
                active
                  ? 'bg-accent/15 text-accent'
                  : 'text-foreground-muted hover:bg-surface-hover hover:text-foreground',
              )}
            >
              {active && (
                <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-accent" />
              )}
              {item.icon}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={() => router.push('/settings')}
          title="Settings"
          aria-label="Open Settings"
          className="flex h-9 w-9 items-center justify-center rounded text-foreground-muted hover:bg-surface-hover hover:text-foreground"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}
