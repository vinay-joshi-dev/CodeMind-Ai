import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth/auth';
import { connectToMongo, isMongoConfigured } from '@/lib/database/mongoose';
import {
  DecisionMemoryModel,
  IntentPlanModel,
  ProjectFileMetadataModel,
  ProjectHistoryModel,
  ProjectModel,
} from '@/lib/database/models';
import { parseValidatedBody } from '@/lib/ai/http-handler';
import { isSecretFilePath, normalizeProjectPath } from '@/lib/security/path-guard';
import { DECISION_CATEGORIES, DECISION_STATUSES } from '@/types/memory';

const syncPayloadSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(1000).default(''),
  framework: z.string().max(40).default('unknown'),
  files: z
    .array(
      z.object({
        path: z.string().min(1),
        language: z.string(),
        size: z.number().int().nonnegative(),
        version: z.number().int().positive(),
        content: z.string().max(200_000),
      }),
    )
    .max(300),
  memories: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        context: z.string(),
        decision: z.string(),
        rationale: z.string(),
        alternatives: z.array(z.string()),
        consequences: z.array(z.string()),
        affectedFiles: z.array(z.string()),
        category: z.enum(DECISION_CATEGORIES),
        status: z.enum(DECISION_STATUSES),
        source: z.enum(['manual', 'agent', 'intent', 'chat']),
      }),
    )
    .max(200)
    .default([]),
  intentPlans: z
    .array(
      z.object({
        id: z.string(),
        prompt: z.string(),
        detectedIntent: z.string(),
        desiredOutcome: z.string(),
        proposedSolution: z.string(),
        filesAffected: z.array(z.string()),
        status: z.enum(['draft', 'approved', 'rejected', 'converted']),
      }),
    )
    .max(100)
    .default([]),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: 'Cloud sync requires MONGODB_URI. Local IndexedDB storage remains active.' },
      { status: 503 },
    );
  }

  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Sign in required for cloud sync.' }, { status: 401 });
  }

  const parsed = await parseValidatedBody(request, (raw) => syncPayloadSchema.parse(raw));
  if (!parsed.ok) return parsed.response;

  const { id: clientProjectId } = await context.params;
  await connectToMongo();

  const cloudProject = await ProjectModel.findOneAndUpdate(
    { ownerId: session.user.id, clientProjectId },
    {
      $set: {
        name: parsed.data.name,
        description: parsed.data.description,
        framework: parsed.data.framework,
      },
    },
    { upsert: true, new: true },
  );

  // Sync non-secret file metadata
  for (const file of parsed.data.files) {
    const safePath = normalizeProjectPath(file.path);
    if (isSecretFilePath(safePath)) continue;

    await ProjectFileMetadataModel.findOneAndUpdate(
      { projectId: cloudProject._id, path: safePath },
      {
        $set: {
          ownerId: session.user.id,
          language: file.language,
          size: file.size,
          version: file.version,
          contentSnippet: file.content,
        },
      },
      { upsert: true },
    );
  }

  for (const mem of parsed.data.memories) {
    await DecisionMemoryModel.findOneAndUpdate(
      { projectId: cloudProject._id, clientMemoryId: mem.id },
      {
        $set: {
          ownerId: session.user.id,
          title: mem.title,
          context: mem.context,
          decision: mem.decision,
          rationale: mem.rationale,
          alternatives: mem.alternatives,
          consequences: mem.consequences,
          affectedFiles: mem.affectedFiles,
          category: mem.category,
          status: mem.status,
          source: mem.source,
        },
      },
      { upsert: true },
    );
  }

  for (const plan of parsed.data.intentPlans) {
    await IntentPlanModel.findOneAndUpdate(
      { projectId: cloudProject._id, clientPlanId: plan.id },
      {
        $set: {
          ownerId: session.user.id,
          prompt: plan.prompt,
          detectedIntent: plan.detectedIntent,
          desiredOutcome: plan.desiredOutcome,
          proposedSolution: plan.proposedSolution,
          filesAffected: plan.filesAffected,
          status: plan.status,
        },
      },
      { upsert: true },
    );
  }

  await ProjectHistoryModel.create({
    projectId: cloudProject._id,
    ownerId: session.user.id,
    label: 'Cloud sync checkpoint',
    source: 'manual',
    fileCount: parsed.data.files.length,
  });

  return NextResponse.json({
    synced: true,
    cloudProjectId: String(cloudProject._id),
    syncedAt: Date.now(),
  });
}
