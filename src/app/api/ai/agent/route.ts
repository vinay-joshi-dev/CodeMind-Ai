import { NextResponse } from 'next/server';
import {
  createErrorJsonResponse,
  parseValidatedBody,
} from '@/lib/ai/http-handler';
import {
  extractProviderCredentialsFromHeaders,
  getAIAdapter,
} from '@/lib/ai/registry';
import {
  agentProposalOutputSchema,
  agentTurnRequestSchema,
} from '@/lib/validation/schemas';
import { buildAgentPrompt } from '@/features/agent/prompts';
import { normalizeProjectPath } from '@/lib/security/path-guard';

export async function POST(request: Request) {
  const parsed = await parseValidatedBody(request, (raw) => agentTurnRequestSchema.parse(raw));
  if (!parsed.ok) return parsed.response;

  try {
    const data = parsed.data;
    const creds = extractProviderCredentialsFromHeaders(request.headers, data.config.provider);
    const adapter = getAIAdapter(data.config.provider);

    const prompts = buildAgentPrompt({
      prompt: data.prompt,
      projectSummary: data.projectSummary,
      fileTree: data.fileTree,
      currentFile: data.currentFile,
      selectedCode: data.selectedCode,
      relevantFiles: data.relevantFiles,
      relatedDecisions: data.relatedDecisions,
      intentPlanContext: data.intentPlanContext,
      previousTaskContext: data.previousTaskContext,
    });

    const result = await adapter.generateAgentResponse({
      model: data.config.model,
      apiKey: creds.apiKey,
      baseUrl: data.config.baseUrl ?? creds.baseUrl,
      temperature: data.config.temperature ?? 0.15,
      maxTokens: data.config.maxTokens ?? 8192,
      systemPrompt: prompts.systemPrompt,
      messages: [{ role: 'user', content: prompts.userPrompt }],
      schema: agentProposalOutputSchema,
      schemaName: 'AgentProposal',
      signal: request.signal,
    });

    // Normalize and validate every proposed file path on the server
    const sanitizedFileChanges = result.fileChanges.map((fc) => ({
      ...fc,
      path: normalizeProjectPath(fc.path),
    }));

    return NextResponse.json({
      proposal: {
        ...result,
        fileChanges: sanitizedFileChanges,
      },
    });
  } catch (err) {
    return createErrorJsonResponse(err);
  }
}
