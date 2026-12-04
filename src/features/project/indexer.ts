import type { FileImportExportInfo, ProjectFile, ProjectFramework, ProjectIndex } from '@/types/project';
import {
  parseGitignorePatterns,
  shouldIndexFile,
} from '@/lib/security/path-guard';

const IMPORT_REGEX = /(?:import\s+(?:[\s\S]*?\s+from\s+)?|require\s*\(\s*)['"]([^'"]+)['"]/g;
const EXPORT_REGEX = /export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var|type|interface|enum)\s+([A-Za-z0-9_$]+)/g;

const CONFIG_FILE_NAMES = new Set([
  'package.json',
  'tsconfig.json',
  'next.config.ts',
  'next.config.mjs',
  'next.config.js',
  'vite.config.ts',
  'vite.config.js',
  'tailwind.config.ts',
  'tailwind.config.js',
  'vitest.config.ts',
  'playwright.config.ts',
  '.gitignore',
]);

export function extractImportsAndExports(path: string, content: string): FileImportExportInfo {
  const imports = new Set<string>();
  const exports = new Set<string>();
  const symbols = new Set<string>();

  let match: RegExpExecArray | null;
  const importRegex = new RegExp(IMPORT_REGEX.source, 'g');
  while ((match = importRegex.exec(content)) !== null) {
    if (match[1]) imports.add(match[1]);
  }

  const exportRegex = new RegExp(EXPORT_REGEX.source, 'g');
  while ((match = exportRegex.exec(content)) !== null) {
    if (match[1]) {
      exports.add(match[1]);
      symbols.add(match[1]);
    }
  }

  return {
    path,
    imports: Array.from(imports),
    exports: Array.from(exports),
    symbols: Array.from(symbols),
  };
}

export function detectFrameworks(
  files: ProjectFile[],
  dependencies: Record<string, string>,
  devDependencies: Record<string, string>,
): ProjectFramework[] {
  const allDeps = { ...dependencies, ...devDependencies };
  const detected = new Set<ProjectFramework>();

  if ('next' in allDeps || files.some((f) => f.path.startsWith('next.config.'))) {
    detected.add('nextjs');
  }
  if ('vite' in allDeps || files.some((f) => f.path.startsWith('vite.config.'))) {
    detected.add('vite');
  }
  if ('react' in allDeps || files.some((f) => f.path.endsWith('.tsx') || f.path.endsWith('.jsx'))) {
    detected.add('react');
  }
  if (files.some((f) => f.path === 'package.json') && !detected.has('nextjs') && !detected.has('vite')) {
    detected.add('node');
  }
  if (files.some((f) => f.path.endsWith('.py'))) {
    detected.add('python');
  }
  if (files.some((f) => f.path.endsWith('.html')) && detected.size === 0) {
    detected.add('html-css-js');
  }

  return detected.size > 0 ? Array.from(detected) : ['unknown'];
}

export function buildProjectIndex(projectId: string, files: ProjectFile[]): ProjectIndex {
  const gitignoreFile = files.find((f) => f.path === '.gitignore');
  const gitignorePatterns = gitignoreFile ? parseGitignorePatterns(gitignoreFile.content) : [];

  const indexableFiles = files.filter((f) =>
    shouldIndexFile(f.path, f.size, gitignorePatterns),
  );

  const languages: Record<string, number> = {};
  const configFiles: string[] = [];
  const importGraph: Record<string, FileImportExportInfo> = {};
  let totalSize = 0;

  let dependencies: Record<string, string> = {};
  let devDependencies: Record<string, string> = {};

  const pkgFile = indexableFiles.find((f) => f.path === 'package.json');
  if (pkgFile) {
    try {
      const parsed = JSON.parse(pkgFile.content) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      dependencies = parsed.dependencies ?? {};
      devDependencies = parsed.devDependencies ?? {};
    } catch {
      // Ignore malformed package.json during indexing
    }
  }

  for (const file of indexableFiles) {
    totalSize += file.size;
    languages[file.language] = (languages[file.language] ?? 0) + 1;

    const baseName = file.path.split('/').pop() ?? file.path;
    if (CONFIG_FILE_NAMES.has(baseName)) {
      configFiles.push(file.path);
    }

    if (['typescript', 'javascript'].includes(file.language)) {
      importGraph[file.path] = extractImportsAndExports(file.path, file.content);
    }
  }

  const frameworks = detectFrameworks(indexableFiles, dependencies, devDependencies);
  const fileTree = indexableFiles.map((f) => f.path).sort();

  const depNames = Object.keys(dependencies).slice(0, 20).join(', ') || 'none';
  const summary = [
    `Frameworks: ${frameworks.join(', ')}`,
    `Files indexed: ${indexableFiles.length}`,
    `Languages: ${Object.entries(languages).map(([k, v]) => `${k}(${v})`).join(', ') || 'none'}`,
    `Dependencies: ${depNames}`,
    `Config files: ${configFiles.join(', ') || 'none'}`,
    `File tree:\n${fileTree.slice(0, 80).map((p) => `- ${p}`).join('\n')}`,
  ].join('\n');

  return {
    projectId,
    indexedAt: Date.now(),
    totalFiles: indexableFiles.length,
    totalSize,
    languages,
    frameworks,
    dependencies,
    devDependencies,
    configFiles,
    fileTree,
    importGraph,
    summary,
  };
}
