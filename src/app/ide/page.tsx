import { Suspense } from 'react';
import { IdeWorkspace } from '@/components/layout/ide-workspace';

export default function IdePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-background text-xs text-foreground-muted">
          Loading CodeMind AI Workspace...
        </div>
      }
    >
      <IdeWorkspace />
    </Suspense>
  );
}
