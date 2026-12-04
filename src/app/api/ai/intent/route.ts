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
  intentRequestSchema,
  intentStructuredOutputSchema,
} from '@/lib/validation/schemas';
import { buildIntentPrompt } from '@/features/intent/service';

export async function POST(request: Request) {
  const parsed = await parseValidatedBody(request, (raw) => intentRequestSchema.parse(raw));
  if (!parsed.ok) return parsed.response;

  try {
    const { config, prompt, projectSummary, relevantFiles, relatedDecisions, followUpMessage } =
      parsed.data;

    const creds = extractProviderCredentialsFromHeaders(request.headers, config.provider);
    const adapter = getAIAdapter(config.provider);

    const prompts = buildIntentPrompt({
      prompt,
      projectSummary,
      relevantFiles,
      relatedDecisions,
      followUpMessage,
    });

    const plan = await adapter.generateStructuredOutput({
      model: config.model,
      apiKey: creds.apiKey,
      baseUrl: config.baseUrl ?? creds.baseUrl,
      temperature: config.temperature ?? 0.15,
      maxTokens: config.maxTokens ?? 4096,
      systemPrompt: prompts.systemPrompt,
      messages: [{ role: 'user', content: prompts.userPrompt }],
      schema: intentStructuredOutputSchema,
      schemaName: 'IntentPlan',
      signal: request.signal,
    });

    return NextResponse.json({ plan });
  } catch (err) {
    return createErrorJsonResponse(err);
  }
}
