'use client';

import * as React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  PackageCheck,
  Play,
  ShieldCheck,
  Square,
  Terminal as TerminalIcon,
} from 'lucide-react';
import { useUIStore } from '@/stores/ui-store';
import { useProjectStore } from '@/stores/project-store';
import { useEditorStore } from '@/stores/editor-store';
import {
  checkWebContainerSupport,
  webContainerManager,
  type ExecutionStatus,
} from '@/features/execution/webcontainer-manager';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { ValidationCheckResult } from '@/types/agent';
import { cn } from '@/utils/cn';

export function BottomPanel() {
  const activeTab = useUIStore((s) => s.activeBottomTab);
  const setBottomTab = useUIStore((s) => s.setBottomTab);
  const problems = useUIStore((s) => s.problems);
  const setProblems = useUIStore((s) => s.setProblems);
  const terminalLines = useUIStore((s) => s.terminalLines);
  const outputLines = useUIStore((s) => s.outputLines);
  const aiLogLines = useUIStore((s) => s.aiLogLines);
  const appendLog = useUIStore((s) => s.appendLog);
  const clearLogs = useUIStore((s) => s.clearLogs);

  const files = useProjectStore((s) => s.files);
  const activeProject = useProjectStore((s) => s.activeProject);
  const openFile = useEditorStore((s) => s.openFile);

  const [execStatus, setExecStatus] = React.useState<ExecutionStatus>('idle');
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [depsApproved, setDepsApproved] = React.useState(false);
  const [supportInfo, setSupportInfo] = React.useState<{ supported: boolean; reason?: string }>({
    supported: false,
  });

  React.useEffect(() => {
    const check = checkWebContainerSupport();
    setSupportInfo(check);
    if (!check.supported) {
      setExecStatus('unsupported');
    }
  }, []);

  async function handleRunStaticValidation() {
    if (!activeProject) return;
    appendLog('output', 'Running static TypeScript & JSON validation...', 'info');
    const res = await fetch('/api/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        files: files.map((f) => ({ path: f.path, content: f.content })),
      }),
    });
    const result = (await res.json()) as ValidationCheckResult;
    setProblems(
      result.errors.map((e, idx) => ({
        id: `val_${idx}`,
        file: e.file,
        line: e.line,
        column: e.column,
        message: e.message,
        severity: e.severity,
      })),
    );
    appendLog('output', result.summary, result.passed ? 'success' : 'error');
    if (!result.passed) {
      setBottomTab('problems');
    }
  }

  async function handleInstallDeps() {
    if (!supportInfo.supported || !depsApproved) return;
    setExecStatus('installing');
    appendLog('terminal', '$ npm install (WebContainer sandbox)', 'info');
    try {
      const code = await webContainerManager.installDependencies(files, (chunk) => {
        appendLog('terminal', chunk.trimEnd(), 'info');
      });
      setExecStatus(code === 0 ? 'idle' : 'error');
      appendLog(
        'terminal',
        code === 0 ? 'Dependencies installed.' : `npm install exited with ${code}`,
        code === 0 ? 'success' : 'error',
      );
    } catch (err) {
      setExecStatus('error');
      appendLog('terminal', err instanceof Error ? err.message : 'Install failed', 'error');
    }
  }

  async function handleStartDevServer() {
    if (!supportInfo.supported) return;
    setExecStatus('booting');
    appendLog('terminal', '$ npm run dev (WebContainer sandbox)', 'info');
    try {
      await webContainerManager.runDevServer(
        files,
        (chunk) => appendLog('terminal', chunk, 'info'),
        (port, url) => {
          setPreviewUrl(url);
          setExecStatus('running');
          appendLog('terminal', `Dev server ready on port ${port}: ${url}`, 'success');
          setBottomTab('preview');
        },
        (exitCode) => {
          setExecStatus((prev) => (prev === 'stopped' ? 'stopped' : exitCode === 0 ? 'idle' : 'error'));
          if (exitCode !== 0) {
            appendLog(
              'terminal',
              `Dev server exited with code ${exitCode}. If you saw "command not found", approve & click Install first.`,
              'error',
            );
          }
        },
      );
    } catch (err) {
      setExecStatus('error');
      appendLog('terminal', err instanceof Error ? err.message : 'Dev server failed', 'error');
    }
  }

  function handleStopExecution() {
    webContainerManager.stop();
    setExecStatus('stopped');
    setPreviewUrl(null);
    appendLog('terminal', 'Execution stopped.', 'warn');
  }

  const tabs: Array<{ id: typeof activeTab; label: string; count?: number }> = [
    { id: 'terminal', label: 'Terminal' },
    { id: 'problems', label: 'Problems', count: problems.length },
    { id: 'output', label: 'Output' },
    { id: 'preview', label: 'Preview' },
    { id: 'logs', label: 'AI Activity Logs', count: aiLogLines.length },
  ];

  return (
    <div className="flex h-full flex-col bg-surface">
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-border px-2">
        <div className="flex items-center gap-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setBottomTab(t.id)}
              className={cn(
                'flex items-center gap-1.5 rounded px-2 py-1 text-2xs font-medium transition-colors',
                activeTab === t.id
                  ? 'bg-background text-foreground'
                  : 'text-foreground-muted hover:text-foreground',
              )}
            >
              <span>{t.label}</span>
              {t.count !== undefined && t.count > 0 && (
                <span className="rounded bg-surface-active px-1 text-[10px] text-foreground">
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <Badge variant={execStatus === 'running' ? 'success' : 'muted'}>
            {execStatus.toUpperCase()}
          </Badge>
          <Button
            size="xs"
            variant="secondary"
            disabled={!activeProject}
            onClick={() => void handleRunStaticValidation()}
          >
            <ShieldCheck className="h-3 w-3" /> Validate
          </Button>
          {supportInfo.supported && (
            <>
              <Button
                size="xs"
                variant="secondary"
                disabled={!depsApproved || execStatus === 'installing'}
                onClick={() => void handleInstallDeps()}
              >
                <PackageCheck className="h-3 w-3" /> Install
              </Button>
              {execStatus === 'running' || execStatus === 'booting' || execStatus === 'installing' ? (
                <Button size="xs" variant="danger" onClick={handleStopExecution}>
                  <Square className="h-3 w-3" /> Stop
                </Button>
              ) : (
                <Button size="xs" variant="primary" onClick={() => void handleStartDevServer()}>
                  <Play className="h-3 w-3" /> Run Dev
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto bg-background p-2.5 font-mono text-[11px]">
        {activeTab === 'terminal' && (
          <div className="space-y-2">
            {!supportInfo.supported ? (
              <div className="rounded border border-border bg-surface p-2.5 font-sans text-xs text-foreground-muted">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <TerminalIcon className="h-3.5 w-3.5 text-status-warning" />
                  WebContainer Runtime Fallback Active
                </div>
                <p className="mt-1 text-[11px]">{supportInfo.reason}</p>
              </div>
            ) : (
              <label className="flex items-center gap-2 font-sans text-xs text-foreground-muted">
                <input
                  type="checkbox"
                  checked={depsApproved}
                  onChange={(e) => setDepsApproved(e.target.checked)}
                />
                Approve running <code className="text-foreground">npm install</code> inside browser WebContainer sandbox
              </label>
            )}

            <div className="flex items-center justify-between">
              <span className="font-sans text-[11px] text-foreground-subtle">
                Run <strong>Install</strong> before <strong>Run Dev</strong> for projects with npm dependencies.
              </span>
              {terminalLines.length > 0 && (
                <Button size="xs" variant="ghost" onClick={() => clearLogs('terminal')}>
                  Clear Terminal
                </Button>
              )}
            </div>

            <div className="space-y-0.5">
              {terminalLines.map((line) => (
                <div
                  key={line.id}
                  className={
                    line.level === 'error'
                      ? 'text-red-400'
                      : line.level === 'success'
                        ? 'text-emerald-400'
                        : 'text-foreground-muted'
                  }
                >
                  {line.text}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'problems' && (
          <div className="space-y-1 font-sans text-xs">
            {problems.length === 0 ? (
              <div className="flex items-center gap-2 text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                No syntax or JSON problems detected.
              </div>
            ) : (
              problems.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => openFile(p.file)}
                  className="flex w-full items-start gap-2 rounded px-2 py-1 text-left hover:bg-surface"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-error" />
                  <div>
                    <div className="font-mono text-[11px] text-foreground">
                      {p.file}
                      {p.line ? `:${p.line}:${p.column ?? 1}` : ''}
                    </div>
                    <div className="text-foreground-muted">{p.message}</div>
                  </div>
                </button>
              ))
            )}
          </div>
        )}

        {activeTab === 'output' && (
          <div className="space-y-1">
            {outputLines.length === 0 ? (
              <span className="text-foreground-subtle">No build or validation output yet.</span>
            ) : (
              outputLines.map((l) => (
                <div
                  key={l.id}
                  className={
                    l.level === 'error'
                      ? 'text-red-400'
                      : l.level === 'success'
                        ? 'text-emerald-400'
                        : 'text-foreground-muted'
                  }
                >
                  [{new Date(l.timestamp).toLocaleTimeString()}] {l.text}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'preview' && (
          <div className="h-full font-sans text-xs">
            {previewUrl ? (
              <iframe
                src={previewUrl}
                title="WebContainer Live Preview"
                className="h-full w-full rounded border border-border bg-white"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center text-center text-foreground-muted">
                <Globe className="mb-2 h-6 w-6 text-foreground-subtle" />
                <p className="font-medium text-foreground">No live server running</p>
                <p className="mt-1 max-w-md text-[11px]">
                  {supportInfo.supported
                    ? 'Approve dependency installation and click Run Dev to preview your app in WebContainers.'
                    : 'Live WebContainer preview requires cross-origin isolation. Export your project ZIP or run locally with npm run dev.'}
                </p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="space-y-1">
            <div className="mb-1 flex justify-end">
              <Button size="xs" variant="ghost" onClick={() => clearLogs('ai')}>
                Clear
              </Button>
            </div>
            {aiLogLines.length === 0 ? (
              <span className="text-foreground-subtle">No AI activity logged yet.</span>
            ) : (
              aiLogLines.map((l) => (
                <div key={l.id} className="text-foreground-muted">
                  <span className="text-foreground-subtle">
                    [{new Date(l.timestamp).toLocaleTimeString()}]
                  </span>{' '}
                  {l.text}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
