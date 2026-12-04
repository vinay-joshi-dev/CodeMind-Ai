import type { z } from 'zod';
import type { AIProviderId } from '@/types/ai';
import { AIProviderError } from './errors';

/**
 * Extracts and validates JSON from a model response, tolerating markdown code fences
 * or leading/trailing prose.
 */
export function parseStructuredJson<T>(
  rawText: string,
  schema: z.ZodType<T>,
  provider: AIProviderId,
): T {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new AIProviderError({
      code: 'EMPTY_RESPONSE',
      message: `${provider} returned an empty response.`,
      provider,
      retryable: true,
      statusCode: 502,
    });
  }

  const candidates: string[] = [trimmed];

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    candidates.unshift(fenceMatch[1].trim());
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  let lastError: unknown;
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      return schema.parse(parsed);
    } catch (err) {
      lastError = err;
    }
  }

  const msg = lastError instanceof Error ? lastError.message : 'Invalid JSON structure';
  throw new AIProviderError({
    code: 'VALIDATION_ERROR',
    message: `Structured output validation failed (${provider}): ${msg}`,
    provider,
    retryable: true,
    statusCode: 422,
  });
}
