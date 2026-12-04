import type { Metadata } from 'next';
import './globals.css';
import { AppProviders } from '@/components/providers/app-providers';

export const metadata: Metadata = {
  title: 'CodeMind AI — Agentic Code Editor & Decision Memory',
  description:
    'Local-first AI-powered code editor with Monaco, Intent Mode, autonomous Agent workflows, Diff Review, and persistent Decision Memory.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-background font-sans text-foreground selection:bg-accent/30 selection:text-white">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
