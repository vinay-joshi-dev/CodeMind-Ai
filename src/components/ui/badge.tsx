import * as React from 'react';
import { cn } from '@/utils/cn';

type BadgeVariant = 'default' | 'accent' | 'success' | 'warning' | 'error' | 'muted';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: 'bg-surface-elevated text-foreground border-border',
  accent: 'bg-accent/15 text-blue-300 border-accent/30',
  success: 'bg-status-success/15 text-emerald-300 border-status-success/30',
  warning: 'bg-status-warning/15 text-amber-300 border-status-warning/30',
  error: 'bg-status-error/15 text-red-300 border-status-error/30',
  muted: 'bg-surface text-foreground-muted border-border-subtle',
};

export function Badge({
  children,
  variant = 'default',
  className,
}: {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-2xs font-medium',
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}
