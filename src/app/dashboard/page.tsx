'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  CheckCircle2,
  Edit3,
  FolderOpen,
  Plus,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { AppShellNav } from '@/components/layout/app-shell-nav';
import { useProjectStore } from '@/stores/project-store';
import { useSettingsStore } from '@/stores/settings-store';
import { PROJECT_TEMPLATES } from '@/features/project/templates';
import { extractSafeZipArchive } from '@/features/project/zip-service';
import type { ProjectTemplateId } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { formatRelativeTime } from '@/utils/language';

export default function DashboardPage() {
  const router = useRouter();
  const projects = useProjectStore((s) => s.projects);
  const loadProjects = useProjectStore((s) => s.loadProjects);
  const createProjectFromTemplate = useProjectStore((s) => s.createProjectFromTemplate);
  const createProjectFromFiles = useProjectStore((s) => s.createProjectFromFiles);
  const renameProject = useProjectStore((s) => s.renameProject);
  const deleteProject = useProjectStore((s) => s.deleteProject);

  const providerStatuses = useSettingsStore((s) => s.providerStatuses);
  const refreshProviderStatuses = useSettingsStore((s) => s.refreshProviderStatuses);

  const [showCreateModal, setShowCreateModal] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newDesc, setNewDesc] = React.useState('');
  const [templateId, setTemplateId] = React.useState<ProjectTemplateId>('react-vite');
  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [renameDraft, setRenameDraft] = React.useState('');
  const [importStatus, setImportStatus] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    void loadProjects();
    void refreshProviderStatuses();
  }, [loadProjects, refreshProviderStatuses]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const project = await createProjectFromTemplate(
      newName.trim() || 'New Workspace',
      templateId,
      newDesc.trim(),
    );
    setShowCreateModal(false);
    setNewName('');
    setNewDesc('');
    router.push(`/ide?projectId=${encodeURIComponent(project.id)}`);
  }

  async function handleZipUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportStatus(null);
    try {
      const buffer = await file.arrayBuffer();
      const extracted = await extractSafeZipArchive(buffer);
      if (extracted.files.length === 0) {
        setImportStatus('No eligible text source files found in ZIP archive.');
        return;
      }
      const projName = file.name.replace(/\.zip$/i, '') || 'Imported Project';
      const project = await createProjectFromFiles(projName, extracted.files);
      setImportStatus(
        `Imported ${extracted.files.length} files (${extracted.skipped.length} skipped).`,
      );
      router.push(`/ide?projectId=${encodeURIComponent(project.id)}`);
    } catch (err) {
      setImportStatus(err instanceof Error ? err.message : 'ZIP import failed.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <AppShellNav />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <h1 className="text-lg font-semibold text-foreground">Projects Dashboard</h1>
            <p className="text-xs text-foreground-muted">
              Local-first IndexedDB workspaces with optional cloud sync.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip"
              className="hidden"
              onChange={(e) => void handleZipUpload(e)}
            />
            <Button
              variant="secondary"
              size="md"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" /> Import ZIP
            </Button>
            <Button variant="primary" size="md" onClick={() => setShowCreateModal(true)}>
              <Plus className="h-3.5 w-3.5" /> New Project
            </Button>
          </div>
        </div>

        {importStatus && (
          <div className="rounded border border-border bg-surface p-3 text-xs text-foreground-muted">
            {importStatus}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Recent Projects */}
          <section className="space-y-3 lg:col-span-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
              Recent Workspaces ({projects.length})
            </h2>

            {projects.length === 0 ? (
              <div className="rounded border border-border bg-surface p-6 text-center">
                <p className="text-sm font-medium text-foreground">No workspaces yet</p>
                <p className="mt-1 text-xs text-foreground-muted">
                  Create a starter template or import an existing repository ZIP archive.
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <Button variant="primary" onClick={() => setShowCreateModal(true)}>
                    Create Starter Project
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {projects.map((proj) => (
                  <div
                    key={proj.id}
                    className="flex items-center justify-between rounded border border-border bg-surface p-3 hover:border-border-strong"
                  >
                    <div className="min-w-0 flex-1">
                      {renamingId === proj.id ? (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            await renameProject(proj.id, renameDraft);
                            setRenamingId(null);
                          }}
                          className="flex items-center gap-2"
                        >
                          <Input
                            autoFocus
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            className="h-7 max-w-xs"
                          />
                          <Button type="submit" size="xs" variant="primary">
                            Save
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            onClick={() => setRenamingId(null)}
                          >
                            Cancel
                          </Button>
                        </form>
                      ) : (
                        <>
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/ide?projectId=${encodeURIComponent(proj.id)}`}
                              className="truncate text-sm font-medium text-foreground hover:text-accent"
                            >
                              {proj.name}
                            </Link>
                            <Badge variant="accent">{proj.framework}</Badge>
                            <Badge variant="muted">{proj.source}</Badge>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-foreground-muted">
                            {proj.description || 'Local workspace'} · Updated{' '}
                            {formatRelativeTime(proj.updatedAt)}
                          </p>
                        </>
                      )}
                    </div>

                    <div className="ml-3 flex shrink-0 items-center gap-1">
                      <Link
                        href={`/ide?projectId=${encodeURIComponent(proj.id)}`}
                        className="inline-flex h-7 items-center gap-1 rounded bg-accent/15 px-2.5 text-xs font-medium text-accent hover:bg-accent/25"
                      >
                        <FolderOpen className="h-3.5 w-3.5" /> Open
                      </Link>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => {
                          setRenamingId(proj.id);
                          setRenameDraft(proj.name);
                        }}
                        title="Rename project"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => void deleteProject(proj.id)}
                        title="Delete project"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-status-error" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* AI Provider Status */}
          <aside className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                AI Provider Status
              </h2>
              <Link href="/settings" className="text-2xs text-accent hover:underline">
                Configure
              </Link>
            </div>
            <div className="space-y-2">
              {providerStatuses.map((p) => (
                <div
                  key={p.provider}
                  className="rounded border border-border bg-surface p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-foreground">{p.label}</span>
                    {p.connected ? (
                      <span className="inline-flex items-center gap-1 text-2xs text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-2xs text-foreground-subtle">
                        <XCircle className="h-3.5 w-3.5" /> Not configured
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-foreground-muted">
                    Source: {p.source} · {p.models.length} model(s)
                  </div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </main>

      <Modal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create New Project"
        description="Start with a structured local workspace stored in IndexedDB."
      >
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground-muted">
              Project Name
            </label>
            <Input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. task-tracker-app"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground-muted">
              Description
            </label>
            <Input
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Short description of what you're building"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground-muted">
              Starter Template
            </label>
            <div className="grid gap-1.5">
              {PROJECT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setTemplateId(tpl.id)}
                  className={`rounded border p-2.5 text-left text-xs ${
                    templateId === tpl.id
                      ? 'border-accent bg-accent/15 text-foreground'
                      : 'border-border bg-background text-foreground-muted hover:bg-surface-hover'
                  }`}
                >
                  <div className="font-medium text-foreground">{tpl.name}</div>
                  <div className="mt-0.5 text-[11px] text-foreground-muted">
                    {tpl.description}
                  </div>
                </button>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setShowCreateModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Create & Open IDE
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
