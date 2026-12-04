export type AIProviderId = 'gemini' | 'groq' | 'ollama';

export type AIErrorCode =
  | 'INVALID_API_KEY'
  | 'RATE_LIMITED'
  | 'QUOTA_EXHAUSTED'
  | 'MODEL_UNAVAILABLE'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'EMPTY_RESPONSE'
  | 'VALIDATION_ERROR'
  | 'CANCELLED'
  | 'PROVIDER_ERROR';

export interface AIProviderModel {
  id: string;
  name: string;
  provider: AIProviderId;
  contextWindow: number;
  supportsStructuredOutput: boolean;
  supportsTools: boolean;
  isFreeTier: boolean;
  description: string;
}

export interface AIProviderStatus {
  provider: AIProviderId;
  label: string;
  configured: boolean;
  connected: boolean;
  source: 'server-env' | 'client-byok' | 'local-url' | 'unconfigured';
  models: AIProviderModel[];
  error?: string;
  checkedAt?: number;
}

export interface AIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AIProviderRequestConfig {
  provider: AIProviderId;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface AIErrorPayload {
  code: AIErrorCode;
  message: string;
  provider: AIProviderId;
  retryable: boolean;
  statusCode?: number;
}
