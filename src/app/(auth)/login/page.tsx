'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { BrandLogo } from '@/components/layout/brand-logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function handleCredentials(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await signIn('credentials', {
        email,
        password,
        redirect: false,
      });
      if (res?.error) {
        setError('Invalid credentials or cloud database not configured.');
      } else {
        router.push('/dashboard');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm space-y-5 rounded border border-border bg-surface p-6">
        <div className="flex flex-col items-center text-center">
          <BrandLogo href="/" />
          <h1 className="mt-3 text-base font-semibold text-foreground">Sign in to CodeMind AI</h1>
          <p className="mt-1 text-xs text-foreground-muted">
            Sign in for optional cloud project sync, or continue immediately in local-first Guest mode.
          </p>
        </div>

        <form onSubmit={handleCredentials} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-foreground-muted">Email</label>
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="developer@example.com"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-foreground-muted">Password</label>
            <Input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          {error && <p className="text-xs text-status-error">{error}</p>}
          <Button type="submit" variant="primary" size="md" className="w-full" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>

        <div className="space-y-2 border-t border-border pt-4">
          <Button
            variant="secondary"
            size="md"
            className="w-full"
            onClick={() => void signIn('google', { callbackUrl: '/dashboard' })}
          >
            Continue with Google OAuth
          </Button>
          <Link
            href="/ide"
            className="flex h-8 w-full items-center justify-center rounded border border-accent/40 bg-accent/10 text-xs font-medium text-blue-200 hover:bg-accent/20"
          >
            Continue in Guest / Local-First Mode
          </Link>
        </div>

        <p className="text-center text-xs text-foreground-muted">
          Need a cloud account?{' '}
          <Link href="/register" className="text-accent hover:underline">
            Register
          </Link>
        </p>
      </div>
    </div>
  );
}
