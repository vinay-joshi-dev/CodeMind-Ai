import type { z } from 'zod';
import type { AIMessage, AIProviderId, AIProviderModel } from '@/types/ai';

export interface AIGenerationInput {
  model: string;
  systemPrompt: string;
  messages: AIMessage[];
  apiKey?: string;
  baseUrl?: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface AIStructuredInput<T> extends AIGenerationInput {
  schema: z.ZodType<T>;
  schemaName: string;
}

export interface AIConnectionTestResult {
  connected: boolean;
  latencyMs: number;
  models?: AIProviderModel[];
  error?: string;
}

export interface AIProviderAdapter {
  readonly providerId: AIProviderId;

  generateText(input: AIGenerationInput): Promise<string>;

  streamText(input: AIGenerationInput): AsyncIterable<string>;

  generateStructuredOutput<T>(input: AIStructuredInput<T>): Promise<T>;

  generateAgentResponse<T>(input: AIStructuredInput<T>): Promise<T>;

  testConnection(options: { apiKey?: string; baseUrl?: string; model?: string }): Promise<AIConnectionTestResult>;
}
