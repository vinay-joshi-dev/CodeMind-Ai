import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  extractProviderCredentialsFromHeaders,
  getAIAdapter,
} from '@/lib/ai/registry';
import { getProviderDisplayName } from '@/lib/ai/models';
import { parseValidatedBody } from '@/lib/ai/http-handler';
import { aiProviderIdSchema } from '@/lib/validation/schemas';

const testSchema = z.object({
  provider: aiProviderIdSchema,
  model: z.string().max(120).optional(),
  baseUrl: z.string().url().optional(),
});

export async function POST(request: Request) {
  const parsed = await parseValidatedBody(request, (raw) => testSchema.parse(raw));
  if (!parsed.ok) return parsed.response;

  const { provider, model, baseUrl } = parsed.data;
  const creds = extractProviderCredentialsFromHeaders(request.headers, provider);
  const adapter = getAIAdapter(provider);

  const result = await adapter.testConnection({
    apiKey: creds.apiKey,
    baseUrl: baseUrl ?? creds.baseUrl,
    model,
  });

  return NextResponse.json({
    provider,
    label: getProviderDisplayName(provider),
    configured: result.connected || !result.error?.toLowerCase().includes('not configured'),
    connected: result.connected,
    source: creds.apiKey ? 'client-byok' : provider === 'ollama' ? 'local-url' : 'server-env',
    models: result.models ?? [],
    error: result.error,
    checkedAt: Date.now(),
  });
}
