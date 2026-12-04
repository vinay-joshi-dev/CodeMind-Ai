import type { ProjectFramework, ProjectTemplateId } from '@/types/project';

export interface ProjectTemplate {
  id: ProjectTemplateId;
  name: string;
  description: string;
  framework: ProjectFramework;
  files: Array<{ path: string; content: string }>;
  starterDecisions?: Array<{
    title: string;
    context: string;
    decision: string;
    rationale: string;
    alternatives: string[];
    consequences: string[];
    affectedFiles: string[];
    category: 'Architecture' | 'Frontend' | 'Backend';
  }>;
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'react-vite',
    name: 'React + Vite + TypeScript',
    description: 'Fast client app ready for WebContainers preview and AI editing.',
    framework: 'vite',
    files: [
      {
        path: 'package.json',
        content: JSON.stringify(
          {
            name: 'codemind-vite-app',
            private: true,
            version: '0.1.0',
            type: 'module',
            scripts: {
              dev: 'vite --port 3001 --host',
              build: 'vite build',
            },
            dependencies: {
              react: '^18.3.1',
              'react-dom': '^18.3.1',
            },
            devDependencies: {
              '@vitejs/plugin-react': '^4.3.4',
              typescript: '^5.6.3',
              vite: '^5.4.11',
            },
          },
          null,
          2,
        ),
      },
      {
        path: 'index.html',
        content: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Vite + React + TS</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`,
      },
      {
        path: 'tsconfig.json',
        content: JSON.stringify(
          {
            compilerOptions: {
              target: 'ES2020',
              useDefineForClassFields: true,
              lib: ['ES2020', 'DOM', 'DOM.Iterable'],
              module: 'ESNext',
              skipLibCheck: true,
              moduleResolution: 'bundler',
              allowImportingTsExtensions: true,
              isolatedModules: true,
              noEmit: true,
              jsx: 'react-jsx',
              strict: true,
            },
            include: ['src'],
          },
          null,
          2,
        ),
      },
      {
        path: 'vite.config.ts',
        content: `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
});
`,
      },
      {
        path: 'src/main.tsx',
        content: `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
`,
      },
      {
        path: 'src/App.tsx',
        content: `import { useState } from 'react';
import { TaskList } from './components/TaskList';

export function App() {
  const [filter, setFilter] = useState<'all' | 'active' | 'done'>('all');

  return (
    <main className="app-shell">
      <header className="app-header">
        <h1>Workspace Starter</h1>
        <p>Edit files in Monaco, inspect with Explain My Code, or run Agent Mode.</p>
      </header>
      <div className="filter-bar">
        {(['all', 'active', 'done'] as const).map((mode) => (
          <button
            key={mode}
            className={filter === mode ? 'active' : ''}
            onClick={() => setFilter(mode)}
            type="button"
          >
            {mode}
          </button>
        ))}
      </div>
      <TaskList filter={filter} />
    </main>
  );
}
`,
      },
      {
        path: 'src/components/TaskList.tsx',
        content: `import { useState } from 'react';

interface TaskItem {
  id: string;
  title: string;
  done: boolean;
}

const INITIAL_TASKS: TaskItem[] = [
  { id: '1', title: 'Review Decision Memory records', done: true },
  { id: '2', title: 'Run Intent Mode on performance goals', done: false },
  { id: '3', title: 'Test Agent Mode diff workflow', done: false },
];

export function TaskList({ filter }: { filter: 'all' | 'active' | 'done' }) {
  const [tasks, setTasks] = useState<TaskItem[]>(INITIAL_TASKS);
  const [draft, setDraft] = useState('');

  const visibleTasks = tasks.filter((task) => {
    if (filter === 'active') return !task.done;
    if (filter === 'done') return task.done;
    return true;
  });

  function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    setTasks((prev) => [
      ...prev,
      { id: crypto.randomUUID(), title: draft.trim(), done: false },
    ]);
    setDraft('');
  }

  function toggleTask(id: string) {
    setTasks((prev) =>
      prev.map((task) => (task.id === id ? { ...task, done: !task.done } : task)),
    );
  }

  return (
    <section className="task-panel">
      <form onSubmit={addTask} className="task-form">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add a task..."
        />
        <button type="submit">Add</button>
      </form>
      <ul className="task-list">
        {visibleTasks.map((task) => (
          <li key={task.id}>
            <label>
              <input
                type="checkbox"
                checked={task.done}
                onChange={() => toggleTask(task.id)}
              />
              <span className={task.done ? 'done' : ''}>{task.title}</span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
`,
      },
      {
        path: 'src/styles.css',
        content: `body {
  margin: 0;
  font-family: system-ui, -apple-system, sans-serif;
  background: #0f172a;
  color: #e2e8f0;
}

.app-shell {
  max-width: 640px;
  margin: 48px auto;
  padding: 24px;
  background: #1e293b;
  border: 1px solid #334155;
  border-radius: 8px;
}

.filter-bar {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}

.filter-bar button {
  padding: 6px 12px;
  background: #0f172a;
  color: #cbd5e1;
  border: 1px solid #334155;
  border-radius: 6px;
  cursor: pointer;
}

.filter-bar button.active {
  background: #2563eb;
  color: white;
  border-color: #3b82f6;
}

.task-form {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}

.task-form input {
  flex: 1;
  padding: 8px 12px;
  background: #0f172a;
  color: #f8fafc;
  border: 1px solid #334155;
  border-radius: 6px;
}

.task-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 8px;
}

.done {
  text-decoration: line-through;
  opacity: 0.6;
}
`,
      },
    ],
    starterDecisions: [
      {
        title: 'Keep component state local until shared across routes',
        context: 'Starter task app has self-contained filtering and task list components.',
        decision: 'Use React useState in App and TaskList rather than adding a global store.',
        rationale: 'Minimizes bundle size and boilerplate for small component trees.',
        alternatives: ['Zustand', 'Redux Toolkit'],
        consequences: ['Props pass filter state down one level'],
        affectedFiles: ['src/App.tsx', 'src/components/TaskList.tsx'],
        category: 'Frontend',
      },
    ],
  },
  {
    id: 'node-api',
    name: 'Node + TypeScript API Server',
    description: 'Minimal HTTP JSON server in TypeScript for WebContainers or local editing.',
    framework: 'node',
    files: [
      {
        path: 'package.json',
        content: JSON.stringify(
          {
            name: 'node-ts-api',
            version: '0.1.0',
            type: 'module',
            scripts: {
              dev: 'node server.mjs',
              start: 'node server.mjs',
            },
          },
          null,
          2,
        ),
      },
      {
        path: 'server.mjs',
        content: `import http from 'node:http';

const PORT = process.env.PORT || 3001;

const server = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/health') {
    res.end(JSON.stringify({ ok: true, timestamp: new Date().toISOString() }));
    return;
  }
  res.end(JSON.stringify({ message: 'Hello from Node API', path: req.url }));
});

server.listen(PORT, () => {
  console.log(\`Server running at http://localhost:\${PORT}\`);
});
`,
      },
      {
        path: 'README.md',
        content: '# Node API Starter\n\nRun `npm run dev` inside WebContainers to start the HTTP server.\n',
      },
    ],
  },
  {
    id: 'nextjs-starter',
    name: 'Next.js App Router Template',
    description: 'Structured Next.js + TypeScript starter architecture.',
    framework: 'nextjs',
    files: [
      {
        path: 'package.json',
        content: JSON.stringify(
          {
            name: 'nextjs-starter',
            version: '0.1.0',
            private: true,
            scripts: {
              dev: 'next dev',
              build: 'next build',
            },
            dependencies: {
              next: '^15.0.0',
              react: '^19.0.0',
              'react-dom': '^19.0.0',
            },
            devDependencies: {
              typescript: '^5.7.0',
            },
          },
          null,
          2,
        ),
      },
      {
        path: 'src/app/layout.tsx',
        content: `export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
`,
      },
      {
        path: 'src/app/page.tsx',
        content: `export default function HomePage() {
  return (
    <main>
      <h1>Next.js Starter</h1>
      <p>Ready for Intent Mode and Agent Mode.</p>
    </main>
  );
}
`,
      },
    ],
  },
  {
    id: 'blank-ts',
    name: 'Blank TypeScript Workspace',
    description: 'Clean minimal TypeScript project with zero assumptions.',
    framework: 'unknown',
    files: [
      {
        path: 'tsconfig.json',
        content: JSON.stringify(
          {
            compilerOptions: {
              target: 'ES2022',
              module: 'ESNext',
              strict: true,
              noEmit: true,
            },
          },
          null,
          2,
        ),
      },
      {
        path: 'src/index.ts',
        content: `export function greet(name: string): string {
  return \`Hello, \${name}!\`;
}

console.log(greet('CodeMind AI'));
`,
      },
    ],
  },
];
