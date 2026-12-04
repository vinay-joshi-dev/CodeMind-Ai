import {
  createErrorJsonResponse,
  createTextStreamHttpResponse,
  parseValidatedBody,
} from '@/lib/ai/http-handler';
import {
  extractProviderCredentialsFromHeaders,
  getAIAdapter,
} from '@/lib/ai/registry';
import { explainRequestSchema } from '@/lib/validation/schemas';
import { buildExplainSystemPrompt } from '@/features/explanation/prompts';
import type { AIMessage } from '@/types/ai';

export async function POST(request: Request) {
  const parsed = await parseValidatedBody(request, (raw) => explainRequestSchema.parse(raw));
  if (!parsed.ok) return parsed.response;

  try {
    const {
      config,
      mode,
      filePath,
      language,
      selectedCode,
      surroundingContext,
      projectSummary,
      followUpQuestion,
      previousMessages,
    } = parsed.data;

    const creds = extractProviderCredentialsFromHeaders(request.headers, config.provider);
    const adapter = getAIAdapter(config.provider);

    const systemPrompt = buildExplainSystemPrompt({
      mode,
      filePath,
      language,
      selectedCode,
      surroundingContext,
      projectSummary,
    });

    const messages: AIMessage[] =
      previousMessages && previousMessages.length > 0
        ? [
            ...previousMessages,
            {
              role: 'user',
              content:
                followUpQuestion ||
                `Explain the selected code in ${filePath} using "${mode}" mode.`,
            },
          ]
        : [
            {
              role: 'user',
              content:
                followUpQuestion ||
                `Explain the selected code in ${filePath} using "${mode}" mode.`,
            },
          ];

    const stream = adapter.streamText({
      model: config.model,
      apiKey: creds.apiKey,
      baseUrl: config.baseUrl ?? creds.baseUrl,
      temperature: config.temperature ?? 0.2,
      maxTokens: config.maxTokens ?? 4096,
      systemPrompt,
      messages,
      signal: request.signal,
    });

    return createTextStreamHttpResponse(stream, request.signal);
  } catch (err) {
    return createErrorJsonResponse(err);
  }
}
