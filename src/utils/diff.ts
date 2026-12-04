import { diffLines } from 'diff';

export interface DiffStats {
  additions: number;
  deletions: number;
}

export function computeDiffStats(original: string, modified: string): DiffStats {
  const changes = diffLines(original, modified);
  let additions = 0;
  let deletions = 0;

  for (const part of changes) {
    const lineCount = part.count ?? part.value.split('\n').length;
    if (part.added) {
      additions += lineCount;
    } else if (part.removed) {
      deletions += lineCount;
    }
  }

  return { additions, deletions };
}
