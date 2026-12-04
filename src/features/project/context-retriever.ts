import type { ProjectFile, ProjectIndex } from '@/types/project';
import { parseGitignorePatterns, shouldIndexFile } from '@/lib/security/path-guard';

export interface ContextRetrievalOptions {
  currentFilePath?: string;
  explicitPaths?: string[];
  maxFiles?: number;
  maxTotalChars?: number;
  maxFileChars?: number;
}

export interface RetrievedFileContext {
  path: string;
  content: string;
  score: number;
  reason: string;
}

/**
 * Pluggable context retrieval interface so local embeddings or hybrid retrieval
 * can replace/augment keyword+graph scoring without changing callers.
 */
export interface ContextRetriever {
  retrieve(
    query: string,
    files: ProjectFile[],
    index: ProjectIndex,
    options?: ContextRetrievalOptions,
  ): RetrievedFileContext[];
}

function tokenize(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .split(/[^a-z0-9_]+/)
        .filter((token) => token.length >= 2),
    ),
  );
}

export class KeywordAndGraphRetriever implements ContextRetriever {
  retrieve(
    query: string,
    files: ProjectFile[],
    index: ProjectIndex,
    options: ContextRetrievalOptions = {},
  ): RetrievedFileContext[] {
    const maxFiles = options.maxFiles ?? 10;
    const maxTotalChars = options.maxTotalChars ?? 42_000;
    const maxFileChars = options.maxFileChars ?? 12_000;

    const gitignoreFile = files.find((f) => f.path === '.gitignore');
    const gitignorePatterns = gitignoreFile ? parseGitignorePatterns(gitignoreFile.content) : [];

    const candidates = files.filter((f) =>
      shouldIndexFile(f.path, f.size, gitignorePatterns),
    );

    const queryTokens = tokenize(query);
    const currentImports = options.currentFilePath
      ? index.importGraph[options.currentFilePath]?.imports ?? []
      : [];
    const explicitSet = new Set(options.explicitPaths ?? []);

    const scored: Array<{ file: ProjectFile; score: number; reason: string }> = [];

    for (const file of candidates) {
      let score = 0;
      const reasons: string[] = [];

      if (file.path === options.currentFilePath) {
        score += 100;
        reasons.push('active file');
      }

      if (explicitSet.has(file.path)) {
        score += 90;
        reasons.push('referenced path');
      }

      if (file.path === 'package.json') {
        score += 25;
        reasons.push('project manifest');
      }

      const lowerPath = file.path.toLowerCase();
      const lowerContent = file.content.slice(0, 15_000).toLowerCase();
      const graphInfo = index.importGraph[file.path];

      for (const token of queryTokens) {
        if (lowerPath.includes(token)) {
          score += 18;
          reasons.push(`path matches "${token}"`);
        }
        if (graphInfo?.exports.some((exp) => exp.toLowerCase().includes(token))) {
          score += 14;
          reasons.push(`export matches "${token}"`);
        }
        if (lowerContent.includes(token)) {
          score += 5;
        }
      }

      if (options.currentFilePath) {
        const stem = file.path.replace(/\.[jt]sx?$/, '');
        if (currentImports.some((imp) => stem.endsWith(imp.replace(/^\.\//, '').replace(/^\.\.\//, '')))) {
          score += 30;
          reasons.push('imported by active file');
        }
        if (graphInfo?.imports.some((imp) => options.currentFilePath?.includes(imp.replace(/^\.\//, '')))) {
          score += 20;
          reasons.push('imports active file');
        }
      }

      if (score > 0 || candidates.length <= maxFiles) {
        scored.push({
          file,
          score: score || 1,
          reason: reasons.slice(0, 3).join(', ') || 'project context',
        });
      }
    }

    scored.sort((a, b) => b.score - a.score);

    const selected: RetrievedFileContext[] = [];
    let runningChars = 0;

    for (const item of scored) {
      if (selected.length >= maxFiles) break;
      const truncated =
        item.file.content.length > maxFileChars
          ? `${item.file.content.slice(0, maxFileChars)}\n// ... [truncated at ${maxFileChars} chars]`
          : item.file.content;

      if (runningChars + truncated.length > maxTotalChars && selected.length > 0) {
        continue;
      }

      runningChars += truncated.length;
      selected.push({
        path: item.file.path,
        content: truncated,
        score: item.score,
        reason: item.reason,
      });
    }

    return selected;
  }
}

export const defaultContextRetriever: ContextRetriever = new KeywordAndGraphRetriever();
