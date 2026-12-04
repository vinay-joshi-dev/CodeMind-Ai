'use client';

import * as React from 'react';
import Link from 'next/link';
import { Keyboard, Shield, Sliders } from 'lucide-react';
import { AppShellNav } from '@/components/layout/app-shell-nav';
import { ProviderSettingsCard } from '@/components/settings/provider-settings-card';
import { useSettingsStore } from '@/stores/settings-store';
import { Input } from '@/components/ui/input';

export default function SettingsPage() {
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);

  return (
    <div className="min-h-screen bg-background">
      <AppShellNav />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
          <div>
            <h1 className="text-lg font-semibold text-foreground">Settings</h1>
            <p className="text-xs text-foreground-muted">
              Configure AI providers, Monaco editor behavior, privacy, and shortcuts.
            </p>
          </div>
          <Link
            href="/settings/providers"
            className="text-xs text-accent hover:underline"
          >
            Dedicated Provider View →
          </Link>
        </div>

        <ProviderSettingsCard />

        {/* Editor Preferences */}
        <section className="space-y-4 rounded border border-border bg-surface p-4">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-semibold text-foreground">Editor Preferences</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-foreground-muted">Font Size (px)</label>
              <Input
                type="number"
                min={10}
                max={24}
                value={settings.editor.fontSize}
                onChange={(e) =>
                  void updateSettings({
                    editor: { ...settings.editor, fontSize: Number(e.target.value) || 13 },
                  })
                }
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-foreground-muted">Tab Size</label>
              <select
                value={settings.editor.tabSize}
                onChange={(e) =>
                  void updateSettings({
                    editor: { ...settings.editor, tabSize: Number(e.target.value) },
                  })
                }
                className="h-8 w-full rounded border border-border bg-background px-2 text-xs text-foreground"
              >
                <option value={2}>2 spaces</option>
                <option value={4}>4 spaces</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-foreground-muted">Word Wrap</label>
              <select
                value={settings.editor.wordWrap}
                onChange={(e) =>
                  void updateSettings({
                    editor: {
                      ...settings.editor,
                      wordWrap: e.target.value as 'on' | 'off',
                    },
                  })
                }
                className="h-8 w-full rounded border border-border bg-background px-2 text-xs text-foreground"
              >
                <option value="off">Off</option>
                <option value="on">On</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1 text-xs text-foreground-muted">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={settings.editor.minimap}
                onChange={(e) =>
                  void updateSettings({
                    editor: { ...settings.editor, minimap: e.target.checked },
                  })
                }
              />
              Show Minimap
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={settings.editor.lineNumbers === 'on'}
                onChange={(e) =>
                  void updateSettings({
                    editor: {
                      ...settings.editor,
                      lineNumbers: e.target.checked ? 'on' : 'off',
                    },
                  })
                }
              />
              Show Line Numbers
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={settings.editor.autoSave}
                onChange={(e) =>
                  void updateSettings({
                    editor: { ...settings.editor, autoSave: e.target.checked },
                  })
                }
              />
              Auto Save to IndexedDB
            </label>
          </div>
        </section>

        {/* Privacy & Local Storage */}
        <section className="space-y-3 rounded border border-border bg-surface p-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-foreground">Privacy & Local Storage</h2>
          </div>
          <label className="flex items-center gap-2 text-xs text-foreground-muted">
            <input
              type="checkbox"
              checked={settings.privacy.allowCloudSync}
              onChange={(e) =>
                void updateSettings({
                  privacy: { ...settings.privacy, allowCloudSync: e.target.checked },
                })
              }
            />
            Allow manual Cloud Sync when signed in (local source code is never uploaded automatically)
          </label>
        </section>

        {/* Keyboard Shortcuts */}
        <section className="space-y-3 rounded border border-border bg-surface p-4">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-foreground-muted" />
            <h2 className="text-sm font-semibold text-foreground">Keyboard Shortcuts</h2>
          </div>
          <div className="grid gap-2 text-xs sm:grid-cols-2">
            {[
              ['Command Palette', 'Ctrl / Cmd + K'],
              ['Save Current File', 'Ctrl / Cmd + S'],
              ['Send Agent Prompt', 'Ctrl / Cmd + Enter'],
              ['Find in Editor', 'Ctrl / Cmd + F'],
              ['Find & Replace', 'Ctrl / Cmd + H'],
            ].map(([label, keys]) => (
              <div
                key={label}
                className="flex items-center justify-between rounded border border-border bg-background px-3 py-2"
              >
                <span className="text-foreground-muted">{label}</span>
                <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                  {keys}
                </kbd>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
