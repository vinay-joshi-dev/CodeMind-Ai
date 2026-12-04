'use client';

import * as React from 'react';
import { Sparkles, Square } from 'lucide-react';
import { EXPLANATION_MODES, type ExplanationMode } from '@/types/explanation';
import { useProjectStore } from '@/stores/project-store';
import { useEditorStore } from '@/stores/editor-store';
import { useSettingsStore } from '@/stores/settings-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export function ExplainPanel() {
  const files = useProjectStore((s) => s.files);
  const projectIndex = useProjectStore((s) => s.projectIndex);
  const activeFilePath = useEditorStore((s) => s.activeFilePath);
  const selectedCode = useEditorStore((s) => s.selectedCode);
  const settings = useSettingsStore((s) => s.settings);

  const [mode, setMode] = React.useState<ExplanationMode>('simple');
  const [explanation, setExplanation] = React.useState('');
  const [followUp, setFollowUp] = React.useState('');
  const [history, setHistory] = React.useState<Array<{ role: 'user' | 'assistant'; content: string }>>([]);
  const [isStreaming, setIsStreaming] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  const activeFile = files.find((f) => f.path === activeFilePath);
  const targetCode = selectedCode.trim()
    ? selectedCode
    : activeFile?.content.slice(0, 20000) || projectIndex?.summary || '';

  async function runExplanation(question?: string) {
    if (!targetCode) {
      setError('Open a file or select code in Monaco Editor to explain.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);
    setError(null);
    if (!question) {
      setExplanation('');
      setHistory([]);
    }

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (settings.preferredProvider === 'gemini' && settings.localByokKeys.gemini) {
        headers['x-gemini-key'] = settings.localByokKeys.gemini;
      }
      if (settings.preferredProvider === 'groq' && settings.localByokKeys.groq) {
        headers['x-groq-key'] = settings.localByokKeys.groq;
      }

      const res = await fetch('/api/ai/explain', {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          config: {
            provider: settings.preferredProvider,
            model: settings.preferredModel,
            baseUrl: settings.preferredProvider === 'ollama' ? settings.ollamaBaseUrl : undefined,
          },
          mode,
          filePath: activeFile?.path || 'project-architecture',
          language: activeFile?.language || 'typescript',
          selectedCode: targetCode,
          surroundingContext: selectedCode.trim() ? activeFile?.content.slice(0, 12000) : undefined,
          projectSummary: projectIndex?.summary,
          followUpQuestion: question,
          previousMessages: question ? history : undefined,
        }),
      });

      if (!res.ok || !res.body) {
        const err = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
        throw new Error(err.message || err.error || `Explain failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        if (question) {
          setHistory((prev) => {
            const withoutLastAssistant =
              prev[prev.length - 1]?.role === 'assistant' ? prev.slice(0, -1) : prev;
            return [...withoutLastAssistant, { role: 'assistant', content: acc }];
          });
        } else {
          setExplanation(acc);
        }
      }

      if (!question) {
        setHistory([{ role: 'assistant', content: acc }]);
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'Explanation failed.');
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  }

  async function handleFollowUp(e: React.FormEvent) {
    e.preventDefault();
    const q = followUp.trim();
    if (!q) return;
    setFollowUp('');
    setHistory((prev) => [...prev, { role: 'user', content: q }]);
    await runExplanation(q);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
          <span className="text-xs font-semibold text-foreground">Explain My Code</span>
        </div>
        <Badge variant="muted">
          {selectedCode.trim() ? 'Selection' : activeFile ? activeFile.name : 'Project'}
        </Badge>
      </div>

      <div className="border-b border-border p-2.5">
        <label className="mb-1 block text-2xs font-medium text-foreground-muted">
          Explanation Mode
        </label>
        <div className="grid grid-cols-2 gap-1">
          {EXPLANATION_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              title={m.description}
              className={`rounded border px-2 py-1 text-left text-2xs transition-colors ${
                mode === m.id
                  ? 'border-accent bg-accent/15 text-foreground'
                  : 'border-border bg-background text-foreground-muted hover:bg-surface-hover'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="mt-2 flex items-center gap-1.5">
          {isStreaming ? (
            <Button
              variant="danger"
              size="xs"
              className="w-full"
              onClick={() => abortRef.current?.abort()}
            >
              <Square className="h-3 w-3" /> Stop
            </Button>
          ) : (
            <Button
              variant="primary"
              size="xs"
              className="w-full"
              onClick={() => void runExplanation()}
              disabled={!targetCode}
            >
              <Sparkles className="h-3 w-3" /> Explain {selectedCode.trim() ? 'Selection' : 'File'}
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
        {error && (
          <div className="rounded border border-status-error/40 bg-status-error/10 p-2 text-[11px] text-red-300">
            {error}
          </div>
        )}

        {!explanation && history.length === 0 && !error && (
          <p className="text-foreground-subtle">
            Highlight code in Monaco Editor (or explain the whole active file) and pick one of the 8 analysis modes above.
          </p>
        )}

        {explanation && (
          <div className="whitespace-pre-wrap rounded border border-border bg-background p-2.5 leading-relaxed text-foreground-muted">
            {explanation}
          </div>
        )}

        {history.slice(1).map((item, idx) => (
          <div
            key={idx}
            className={`whitespace-pre-wrap rounded border p-2.5 leading-relaxed ${
              item.role === 'user'
                ? 'border-accent/30 bg-accent/10 text-foreground'
                : 'border-border bg-background text-foreground-muted'
            }`}
          >
            {item.content}
          </div>
        ))}
      </div>

      <form onSubmit={handleFollowUp} className="flex gap-1.5 border-t border-border p-2">
        <Input
          value={followUp}
          onChange={(e) => setFollowUp(e.target.value)}
          placeholder="Ask a follow-up about this code..."
          disabled={!explanation && history.length === 0}
        />
        <Button
          type="submit"
          variant="secondary"
          size="sm"
          disabled={isStreaming || !followUp.trim()}
        >
          Ask
        </Button>
      </form>
    </div>
  );
}
