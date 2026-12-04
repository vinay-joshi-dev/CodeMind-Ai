'use client';

import * as React from 'react';
import { CheckCircle2, Cpu, RefreshCw, XCircle } from 'lucide-react';
import type { AIProviderId } from '@/types/ai';
import { useSettingsStore } from '@/stores/settings-store';
import { getDefaultModelForProvider, getModelsForProvider } from '@/lib/ai/models';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export function ProviderSettingsCard() {
  const settings = useSettingsStore((s) => s.settings);
  const providerStatuses = useSettingsStore((s) => s.providerStatuses);
  const isTestingProvider = useSettingsStore((s) => s.isTestingProvider);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const refreshProviderStatuses = useSettingsStore((s) => s.refreshProviderStatuses);
  const testProvider = useSettingsStore((s) => s.testProvider);

  const [geminiKey, setGeminiKey] = React.useState(settings.localByokKeys.gemini ?? '');
  const [groqKey, setGroqKey] = React.useState(settings.localByokKeys.groq ?? '');
  const [ollamaUrl, setOllamaUrl] = React.useState(settings.ollamaBaseUrl);
  const [testMessages, setTestMessages] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    setGeminiKey(settings.localByokKeys.gemini ?? '');
    setGroqKey(settings.localByokKeys.groq ?? '');
    setOllamaUrl(settings.ollamaBaseUrl);
  }, [settings]);

  React.useEffect(() => {
    void refreshProviderStatuses();
  }, [refreshProviderStatuses]);

  const activeStatus = providerStatuses.find((p) => p.provider === settings.preferredProvider);
  const availableModels =
    activeStatus?.models && activeStatus.models.length > 0
      ? activeStatus.models
      : getModelsForProvider(settings.preferredProvider);

  async function handleSaveKeys() {
    await updateSettings({
      ollamaBaseUrl: ollamaUrl.trim() || 'http://localhost:11434',
      localByokKeys: {
        gemini: geminiKey.trim() || undefined,
        groq: groqKey.trim() || undefined,
      },
    });
    await refreshProviderStatuses();
  }

  async function handleTest(provider: AIProviderId) {
    await handleSaveKeys();
    const res = await testProvider(
      provider,
      provider === settings.preferredProvider ? settings.preferredModel : undefined,
    );
    setTestMessages((prev) => ({
      ...prev,
      [provider]: res.connected
        ? `Connected (${res.models?.length ?? 0} model(s) available)`
        : res.error || 'Connection failed',
    }));
  }

  return (
    <section className="space-y-4 rounded border border-border bg-surface p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-semibold text-foreground">AI Providers & Models</h2>
        </div>
        <Button size="xs" variant="ghost" onClick={() => void refreshProviderStatuses()}>
          <RefreshCw className="h-3 w-3" /> Refresh
        </Button>
      </div>

      <p className="text-xs text-foreground-muted">
        Server environment keys (<code className="text-foreground">GEMINI_API_KEY</code>,{' '}
        <code className="text-foreground">GROQ_API_KEY</code>) are never exposed to the browser. You may optionally enter your own free-tier key below, stored locally in IndexedDB and forwarded only on your AI requests.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-foreground-muted">
            Preferred Provider
          </label>
          <select
            value={settings.preferredProvider}
            onChange={(e) => {
              const nextProvider = e.target.value as AIProviderId;
              void updateSettings({
                preferredProvider: nextProvider,
                preferredModel: getDefaultModelForProvider(nextProvider),
              });
            }}
            className="h-8 w-full rounded border border-border bg-background px-2.5 text-xs text-foreground"
          >
            <option value="gemini">Google Gemini (Free Tier)</option>
            <option value="groq">Groq Cloud (Free Tier)</option>
            <option value="ollama">Ollama (Local Inference)</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-foreground-muted">
            Preferred Model
          </label>
          <select
            value={
              availableModels.some((m) => m.id === settings.preferredModel)
                ? settings.preferredModel
                : '__custom__'
            }
            onChange={(e) => {
              if (e.target.value !== '__custom__') {
                void updateSettings({ preferredModel: e.target.value });
              }
            }}
            className="h-8 w-full rounded border border-border bg-background px-2.5 text-xs text-foreground"
          >
            {availableModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
            {!availableModels.some((m) => m.id === settings.preferredModel) && (
              <option value="__custom__">{settings.preferredModel} (Custom)</option>
            )}
          </select>
          <Input
            className="mt-1.5 h-7 font-mono text-[11px]"
            value={settings.preferredModel}
            onChange={(e) => void updateSettings({ preferredModel: e.target.value })}
            placeholder="Or enter any custom model ID (e.g. gemini-3.5-flash-lite)"
          />
        </div>
      </div>

      <div className="space-y-3 pt-2">
        {/* Gemini */}
        <div className="rounded border border-border bg-background p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-foreground">Google Gemini (AI Studio Free Tier)</span>
            <StatusPill
              connected={Boolean(
                providerStatuses.find((p) => p.provider === 'gemini')?.connected,
              )}
              source={providerStatuses.find((p) => p.provider === 'gemini')?.source}
            />
          </div>
          <div className="mt-2 flex gap-2">
            <Input
              type="password"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="Optional browser-local Gemini API key (AIza...)"
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={isTestingProvider === 'gemini'}
              onClick={() => void handleTest('gemini')}
            >
              {isTestingProvider === 'gemini' ? 'Testing...' : 'Test'}
            </Button>
          </div>
          {testMessages.gemini && (
            <p className="mt-1.5 text-[11px] text-foreground-muted">{testMessages.gemini}</p>
          )}
        </div>

        {/* Groq */}
        <div className="rounded border border-border bg-background p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-foreground">Groq Cloud (Free Tier)</span>
            <StatusPill
              connected={Boolean(
                providerStatuses.find((p) => p.provider === 'groq')?.connected,
              )}
              source={providerStatuses.find((p) => p.provider === 'groq')?.source}
            />
          </div>
          <div className="mt-2 flex gap-2">
            <Input
              type="password"
              value={groqKey}
              onChange={(e) => setGroqKey(e.target.value)}
              placeholder="Optional browser-local Groq API key (gsk_...)"
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={isTestingProvider === 'groq'}
              onClick={() => void handleTest('groq')}
            >
              {isTestingProvider === 'groq' ? 'Testing...' : 'Test'}
            </Button>
          </div>
          {testMessages.groq && (
            <p className="mt-1.5 text-[11px] text-foreground-muted">{testMessages.groq}</p>
          )}
        </div>

        {/* Ollama */}
        <div className="rounded border border-border bg-background p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-foreground">Ollama (Local Open-Source Models)</span>
            <StatusPill
              connected={Boolean(
                providerStatuses.find((p) => p.provider === 'ollama')?.connected,
              )}
              source="local-url"
            />
          </div>
          <div className="mt-2 flex gap-2">
            <Input
              value={ollamaUrl}
              onChange={(e) => setOllamaUrl(e.target.value)}
              placeholder="http://localhost:11434"
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={isTestingProvider === 'ollama'}
              onClick={() => void handleTest('ollama')}
            >
              {isTestingProvider === 'ollama' ? 'Testing...' : 'Test'}
            </Button>
          </div>
          {testMessages.ollama && (
            <p className="mt-1.5 text-[11px] text-foreground-muted">{testMessages.ollama}</p>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <Button variant="primary" size="sm" onClick={() => void handleSaveKeys()}>
          Save Provider Settings
        </Button>
      </div>
    </section>
  );
}

function StatusPill({ connected, source }: { connected: boolean; source?: string }) {
  return (
    <div className="flex items-center gap-1.5">
      {source && <Badge variant="muted">{source}</Badge>}
      {connected ? (
        <span className="inline-flex items-center gap-1 text-2xs text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" /> Connected
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-2xs text-foreground-subtle">
          <XCircle className="h-3.5 w-3.5" /> Unconfigured
        </span>
      )}
    </div>
  );
}
