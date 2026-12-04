import type { AIErrorCode, AIErrorPayload, AIProviderId } from '@/types/ai';

export class AIProviderError extends Error {
  readonly code: AIErrorCode;
  readonly provider: AIProviderId;
  readonly retryable: boolean;
  readonly statusCode: number;

  constructor(payload: AIErrorPayload) {
    super(payload.message);
    this.name = 'AIProviderError';
    this.code = payload.code;
    this.provider = payload.provider;
    this.retryable = payload.retryable;
    this.statusCode = payload.statusCode ?? 500;
  }

  toJSON(): AIErrorPayload {
    return {
      code: this.code,
      message: this.message,
      provider: this.provider,
      retryable: this.retryable,
      statusCode: this.statusCode,
    };
  }
}

export function classifyProviderError(provider: AIProviderId, err: unknown): AIProviderError {
  if (err instanceof AIProviderError) return err;

  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();

  if (err instanceof Error && err.name === 'AbortError') {
    return new AIProviderError({
      code: 'CANCELLED',
      message: 'Request was cancelled or timed out.',
      provider,
      retryable: false,
      statusCode: 499,
    });
  }

  if (lower.includes('timeout') || lower.includes('timed out')) {
    return new AIProviderError({
      code: 'TIMEOUT',
      message: `${provider} request timed out. Try a smaller context or retry.`,
      provider,
      retryable: true,
      statusCode: 504,
    });
  }

  if (
    lower.includes('api key') ||
    lower.includes('invalid_api_key') ||
    lower.includes('unauthorized') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return new AIProviderError({
      code: 'INVALID_API_KEY',
      message: `Invalid or missing API key for ${provider}. Check Settings or server environment variables.`,
      provider,
      retryable: false,
      statusCode: 401,
    });
  }

  if (
    lower.includes('quota') ||
    lower.includes('resource_exhausted') ||
    lower.includes('insufficient_quota') ||
    lower.includes('billing')
  ) {
    return new AIProviderError({
      code: 'QUOTA_EXHAUSTED',
      message: `${provider} free-tier quota is exhausted. Wait for quota reset or switch to Groq/Ollama in Settings.`,
      provider,
      retryable: false,
      statusCode: 429,
    });
  }

  if (lower.includes('rate limit') || lower.includes('429') || lower.includes('too many requests')) {
    return new AIProviderError({
      code: 'RATE_LIMITED',
      message: `${provider} rate limit reached. Please retry after a short pause.`,
      provider,
      retryable: true,
      statusCode: 429,
    });
  }

  if (lower.includes('model') && (lower.includes('not found') || lower.includes('404') || lower.includes('unavailable'))) {
    return new AIProviderError({
      code: 'MODEL_UNAVAILABLE',
      message: `Selected model is unavailable on ${provider}. Choose another model in Settings.`,
      provider,
      retryable: false,
      statusCode: 404,
    });
  }

  if (lower.includes('econnrefused') || lower.includes('fetch failed') || lower.includes('network')) {
    return new AIProviderError({
      code: 'NETWORK_ERROR',
      message:
        provider === 'ollama'
          ? 'Could not reach local Ollama server. Verify Ollama is running and the base URL is correct.'
          : `Network error contacting ${provider}.`,
      provider,
      retryable: true,
      statusCode: 503,
    });
  }

  return new AIProviderError({
    code: 'PROVIDER_ERROR',
    message: message || `Unexpected error from ${provider}.`,
    provider,
    retryable: false,
    statusCode: 500,
  });
}
