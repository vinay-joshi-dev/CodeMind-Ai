# CodeMind AI

**CodeMind AI** is a local-first, provider-independent AI-powered code editor built with Next.js (App Router), TypeScript (strict mode), Tailwind CSS, Monaco Editor, Zustand, TanStack Query, Dexie (IndexedDB), and free/open-source AI providers (Google Gemini free tier, Groq free tier, and local Ollama).

## Core Features

1. **Full IDE Workspace (`/ide`)**:
   - Multi-tab **Monaco Editor** with syntax highlighting, minimap, line numbers, code folding, find/replace, unsaved indicators, auto-save, and `Ctrl/Cmd+S` save shortcut.
   - Resizable File Explorer, Project Search, Project History snapshots, Command Palette (`Ctrl/Cmd+K`), and 5-tab Bottom Panel (Terminal, Problems, Output, Preview, AI Activity Logs).
2. **Agent Mode & Diff Review**:
   - Explicit state machine (`IDLE → UNDERSTANDING → PLANNING → WAITING_FOR_APPROVAL → EDITING → VALIDATING → COMPLETED / FAILED / CANCELLED`).
   - 14 typed, Zod-validated project inspection, memory, validation, and edit-staging tools.
   - Side-by-side **Monaco Diff Editor** review with per-file Accept/Reject, Accept All, concurrent edit detection, pre-apply snapshots for undo, and static TypeScript/JSON validation.
3. **Intent Mode (`/intent` & IDE panel)**:
   - Analyzes developer intent and inspects relevant project files + Decision Memories before modifying code.
   - Produces Zod-validated structured implementation plans with complexity, affected files, risks, clarifying questions, follow-up refinement, inline plan editing, and one-click conversion to an Agent Task.
4. **Explain My Code**:
   - Supports 8 analysis modes (`Simple`, `Line-by-Line`, `Execution Flow`, `Architecture`, `Complexity Analysis`, `Potential Bugs`, `Code Optimization`, `Best Practices`) on highlighted code or whole files, with streaming responses and follow-up Q&A.
5. **Decision Memory (`/memory` & IDE panel)**:
   - Persistent project-level architectural decision log (`accepted`, `proposed`, `superseded`, `rejected`).
   - Automatically retrieved prior to AI planning/editing, flags conflicting proposals, and offers explicit Preserve vs. Supersede resolution.
   - Inferred decisions require explicit user confirmation before becoming `accepted`.
6. **Project Understanding Engine & ZIP Tools**:
   - Indexes file trees, `.gitignore` rules, dependencies, and ES/TS import/export graphs while excluding secrets (`.env*`, keys), binaries, `node_modules`, and `.git`.
   - Bounded keyword + import-graph context retrieval with pluggable `ContextRetriever` interface.
   - Safe ZIP import (traversal & secret/size guards) and ZIP export.
7. **Execution & Preview**:
   - In-browser **WebContainers** sandbox when cross-origin isolation (`COOP/COEP`) is active, with explicit user approval before `npm install`.
   - Graceful fallback to in-memory TypeScript/JSON static validation and ZIP export where WebContainers are unavailable.
8. **Optional Auth.js + MongoDB Atlas Cloud Sync**:
   - Works 100% in Guest / Local-First IndexedDB mode with zero login.
   - Optional Auth.js (Google, GitHub, Credentials) and Mongoose persistence when `MONGODB_URI` and `AUTH_SECRET` are configured.

## Environment Variables

Copy `.env.example` to `.env.local` and configure as needed (none are required to open and use local-first Guest mode):

```env
# Free AI Providers (server-side only — never exposed to browser)
GEMINI_API_KEY=
GROQ_API_KEY=
OLLAMA_BASE_URL=http://localhost:11434

# Optional Cloud Persistence & Authentication
MONGODB_URI=
AUTH_SECRET=
AUTH_URL=http://localhost:3000
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=
AUTH_GITHUB_ID=
AUTH_GITHUB_SECRET=
```

## Development Commands

```bash
npm install          # Install dependencies
npm run dev          # Start Next.js development server
npm run typecheck    # Run strict TypeScript check (tsc --noEmit)
npm run lint         # Run ESLint
npm test             # Run Vitest unit & integration tests
npm run build        # Build production bundle
npm run test:e2e     # Run Playwright E2E suite
```

## Deployment (Vercel + MongoDB Atlas Free Tier)

1. Push the repository to GitHub.
2. Import the repository in Vercel.
3. Add `GEMINI_API_KEY`, `GROQ_API_KEY`, and optionally `MONGODB_URI`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` in Vercel Environment Variables.
4. Deploy. Users can also supply their own free-tier Gemini/Groq keys locally in browser Settings or connect a local Ollama instance.
