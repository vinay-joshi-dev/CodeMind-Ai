import type { DecisionConflict, DecisionMemory, DecisionStatus, DecisionSuggestion } from '@/types/memory';
import { createId, localMemoryRepo } from '@/lib/storage/local-repositories';

function tokenize(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .split(/[^a-z0-9_/-]+/)
        .filter((t) => t.length >= 2),
    ),
  );
}

/**
 * Retrieves relevant project decisions matching target files, query keywords, or category.
 */
export function retrieveRelevantDecisions(
  memories: DecisionMemory[],
  query: string,
  targetPaths: string[] = [],
  limit = 10,
): DecisionMemory[] {
  const tokens = tokenize(query);
  const pathSet = new Set(targetPaths.map((p) => p.toLowerCase()));

  const scored = memories
    .filter((m) => m.status === 'accepted' || m.status === 'proposed')
    .map((mem) => {
      let score = mem.status === 'accepted' ? 10 : 3;

      for (const file of mem.affectedFiles) {
        const lowerFile = file.toLowerCase();
        if (
          pathSet.has(lowerFile) ||
          targetPaths.some(
            (tp) =>
              tp.toLowerCase().startsWith(lowerFile) ||
              lowerFile.startsWith(tp.toLowerCase()),
          )
        ) {
          score += 35;
        }
      }

      const haystack = `${mem.title} ${mem.decision} ${mem.rationale} ${mem.category} ${mem.context}`.toLowerCase();
      for (const tok of tokens) {
        if (haystack.includes(tok)) {
          score += 6;
        }
      }

      return { mem, score };
    })
    .filter((item) => item.score > 10 || memories.length <= limit)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((item) => item.mem);
}

/**
 * Heuristic conflict check supplementing AI conflict detection: flags accepted decisions
 * whose affectedFiles overlap with proposed edits or whose alternatives match proposed keywords.
 */
export function detectLocalDecisionConflicts(
  acceptedMemories: DecisionMemory[],
  proposedPaths: string[],
  proposalSummary: string,
): DecisionConflict[] {
  const conflicts: DecisionConflict[] = [];
  const lowerSummary = proposalSummary.toLowerCase();

  for (const mem of acceptedMemories) {
    if (mem.status !== 'accepted') continue;

    const overlappingFiles = proposedPaths.filter((p) =>
      mem.affectedFiles.some(
        (af) =>
          af === p ||
          (af.endsWith('/') && p.startsWith(af)) ||
          p.startsWith(`${af}/`),
      ),
    );

    const mentionsRejectedAlternative = mem.alternatives.some((alt) => {
      const normalized = alt.trim().toLowerCase();
      return normalized.length >= 4 && lowerSummary.includes(normalized);
    });

    if (mentionsRejectedAlternative || (overlappingFiles.length > 0 && lowerSummary.includes('replace'))) {
      conflicts.push({
        decisionId: mem.id,
        decisionTitle: mem.title,
        originalDecision: mem.decision,
        originalRationale: mem.rationale,
        proposedChange: proposalSummary.slice(0, 300),
        affectedFiles: overlappingFiles.length > 0 ? overlappingFiles : mem.affectedFiles,
        consequences: mem.consequences.length > 0 ? mem.consequences : ['May diverge from established project architecture.'],
        severity: mentionsRejectedAlternative ? 'high' : 'medium',
        resolution: 'pending',
      });
    }
  }

  return conflicts;
}

export async function confirmSuggestedDecision(
  suggestion: DecisionSuggestion,
  status: Extract<DecisionStatus, 'accepted' | 'rejected'> = 'accepted',
): Promise<DecisionMemory> {
  const now = Date.now();
  const record: DecisionMemory = {
    id: createId('mem'),
    projectId: suggestion.projectId,
    title: suggestion.title,
    context: suggestion.context,
    decision: suggestion.decision,
    rationale: suggestion.rationale,
    alternatives: suggestion.alternatives,
    consequences: suggestion.consequences,
    affectedFiles: suggestion.affectedFiles,
    category: suggestion.category,
    status,
    source: suggestion.source,
    createdAt: now,
    updatedAt: now,
  };
  return localMemoryRepo.upsert(record);
}

export async function supersedeDecision(
  oldMemory: DecisionMemory,
  replacement: Omit<DecisionMemory, 'id' | 'createdAt' | 'updatedAt' | 'status'>,
): Promise<{ oldUpdated: DecisionMemory; created: DecisionMemory }> {
  const now = Date.now();
  const created: DecisionMemory = {
    ...replacement,
    id: createId('mem'),
    status: 'accepted',
    createdAt: now,
    updatedAt: now,
  };
  const oldUpdated: DecisionMemory = {
    ...oldMemory,
    status: 'superseded',
    supersededById: created.id,
    updatedAt: now,
  };
  await localMemoryRepo.upsert(oldUpdated);
  await localMemoryRepo.upsert(created);
  return { oldUpdated, created };
}
