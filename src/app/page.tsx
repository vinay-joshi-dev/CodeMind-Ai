import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  Brain,
  Code2,
  Compass,
  FileDiff,
  Lock,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { BrandLogo } from '@/components/layout/brand-logo';

const CAPABILITIES = [
  {
    icon: <Bot className="h-4 w-4 text-accent" />,
    title: 'Agent Mode with Diff Review',
    description:
      'State-machine coding agent inspects your file tree, plans changes, stages side-by-side Monaco diffs, and runs static/sandbox validation.',
  },
  {
    icon: <Brain className="h-4 w-4 text-amber-400" />,
    title: 'Persistent Decision Memory',
    description:
      'Captures architectural decisions, rationale, and alternatives. Automatically detects conflicts before AI edits diverge from your architecture.',
  },
  {
    icon: <Compass className="h-4 w-4 text-status-info" />,
    title: 'Intent Mode Planning',
    description:
      'Clarifies outcomes, identifies affected files, estimates complexity, and validates plans before any file is modified.',
  },
  {
    icon: <Sparkles className="h-4 w-4 text-emerald-400" />,
    title: 'Explain My Code (8 Modes)',
    description:
      'Analyze selected functions, components, or files across Simple, Line-by-Line, Execution Flow, Complexity, Bugs, and Optimization modes.',
  },
  {
    icon: <FileDiff className="h-4 w-4 text-blue-300" />,
    title: 'Local-First + Free AI Providers',
    description:
      'Runs immediately in IndexedDB with zero mandatory login. Bring free-tier Google Gemini, Groq, or local Ollama models.',
  },
  {
    icon: <Terminal className="h-4 w-4 text-foreground-muted" />,
    title: 'WebContainers & ZIP Portability',
    description:
      'Execute supported Node/Vite apps inside browser WebContainers with graceful static-validation fallback and instant ZIP import/export.',
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-12 max-w-6xl items-center justify-between px-4">
          <BrandLogo href="/" />
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="text-xs text-foreground-muted hover:text-foreground">
              Dashboard
            </Link>
            <Link href="/settings" className="text-xs text-foreground-muted hover:text-foreground">
              AI Providers
            </Link>
            <Link
              href="/ide"
              className="inline-flex items-center gap-1.5 rounded bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
            >
              Launch IDE <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-16">
        <section className="max-w-3xl">
          <div className="inline-flex items-center gap-1.5 rounded border border-border bg-surface px-2.5 py-1 text-2xs text-foreground-muted">
            <Lock className="h-3 w-3 text-accent" />
            100% Free & Open-Source Stack · Local-First IndexedDB · Zero Paid APIs Required
          </div>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            An AI-native code editor that remembers <span className="text-accent">why</span> your architecture exists.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-foreground-muted">
            CodeMind AI combines Monaco Editor, Intent Mode planning, an explicit-approval Agent Mode with side-by-side diffs, and project-level Decision Memory that guards against architectural drift.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/ide"
              className="inline-flex items-center gap-2 rounded bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
            >
              <Code2 className="h-4 w-4" /> Open IDE Workspace
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded border border-border bg-surface px-4 py-2 text-xs font-medium text-foreground hover:bg-surface-hover"
            >
              Manage Projects & Import ZIP
            </Link>
            <Link
              href="/settings"
              className="inline-flex items-center gap-2 rounded border border-border px-4 py-2 text-xs font-medium text-foreground-muted hover:text-foreground"
            >
              Configure Gemini / Groq / Ollama
            </Link>
          </div>
        </section>

        <section className="mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((cap) => (
            <div
              key={cap.title}
              className="rounded border border-border bg-surface p-4 transition-colors hover:border-border-strong"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                {cap.icon}
                {cap.title}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-foreground-muted">
                {cap.description}
              </p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
