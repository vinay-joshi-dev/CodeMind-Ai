'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { BrandLogo } from './brand-logo';
import { cn } from '@/utils/cn';
import { Button } from '@/components/ui/button';

const NAV_LINKS = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/ide', label: 'IDE Workspace' },
  { href: '/intent', label: 'Intent Mode' },
  { href: '/memory', label: 'Decision Memory' },
  { href: '/history', label: 'History' },
  { href: '/settings', label: 'Settings' },
];

export function AppShellNav() {
  const pathname = usePathname();
  const { data: session } = useSession();

  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex h-12 max-w-7xl items-center justify-between px-4">
        <div className="flex items-center gap-6">
          <BrandLogo href="/" />
          <nav className="hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'rounded px-2.5 py-1.5 text-xs font-medium transition-colors',
                    active
                      ? 'bg-accent/15 text-accent'
                      : 'text-foreground-muted hover:bg-surface-hover hover:text-foreground',
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {session?.user ? (
            <>
              <span className="hidden text-xs text-foreground-muted sm:inline">
                {session.user.name || session.user.email}
              </span>
              <Button variant="ghost" size="xs" onClick={() => void signOut({ callbackUrl: '/' })}>
                Sign out
              </Button>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded border border-border bg-background px-2.5 py-1 text-xs text-foreground-muted hover:border-border-strong hover:text-foreground"
            >
              Sign in / Guest
            </Link>
          )}
          <Link
            href="/ide"
            className="rounded bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
          >
            Open IDE
          </Link>
        </div>
      </div>
    </header>
  );
}
