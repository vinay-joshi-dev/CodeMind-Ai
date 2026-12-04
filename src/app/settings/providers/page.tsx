'use client';

import Link from 'next/link';
import { AppShellNav } from '@/components/layout/app-shell-nav';
import { ProviderSettingsCard } from '@/components/settings/provider-settings-card';

export default function ProviderSettingsPage() {
  return (
    <div className="min-h-screen bg-background">
      <AppShellNav />
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <h1 className="text-lg font-semibold text-foreground">AI Provider Settings</h1>
            <p className="text-xs text-foreground-muted">
              Connect Google Gemini, Groq, or local Ollama models.
            </p>
          </div>
          <Link href="/settings" className="text-xs text-accent hover:underline">
            ← All Settings
          </Link>
        </div>

        <ProviderSettingsCard />
      </main>
    </div>
  );
}
