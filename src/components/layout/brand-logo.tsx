import Link from 'next/link';

export function BrandLogo({ href = '/', compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 text-foreground hover:opacity-90">
      <span className="flex h-6 w-6 items-center justify-center rounded border border-accent/40 bg-accent/15 text-accent">
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="8 6 2 12 8 18" />
          <polyline points="16 6 22 12 16 18" />
          <circle cx="12" cy="12" r="2.2" />
        </svg>
      </span>
      {!compact && (
        <span className="text-xs font-semibold tracking-tight text-foreground">
          CodeMind <span className="text-accent">AI</span>
        </span>
      )}
    </Link>
  );
}
