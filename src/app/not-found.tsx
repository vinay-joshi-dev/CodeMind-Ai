import Link from 'next/link';
import { BrandLogo } from '@/components/layout/brand-logo';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-center">
      <BrandLogo href="/" />
      <h1 className="mt-6 text-2xl font-semibold text-foreground">404 — Page Not Found</h1>
      <p className="mt-2 max-w-md text-xs text-foreground-muted">
        The requested workspace or route does not exist. Return to the dashboard or open the IDE.
      </p>
      <div className="mt-6 flex gap-3">
        <Link
          href="/dashboard"
          className="rounded border border-border bg-surface px-4 py-2 text-xs font-medium text-foreground hover:bg-surface-hover"
        >
          Dashboard
        </Link>
        <Link
          href="/ide"
          className="rounded bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
        >
          Open IDE
        </Link>
      </div>
    </div>
  );
}
