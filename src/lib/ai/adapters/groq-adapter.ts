import { createGroq } from '@ai-sdk/groq';
import { generateText, streamText } from 'ai';
import type {
  AIConnectionTestResult,
  AIGenerationInput,
  AIProviderAdapter,
  AIStructuredInput,
} from '../adapter';
import { AIProviderError, classifyProviderError } from '../errors';
import { parseStructuredJson } from '../json-parser';
import { getDefaultModelForProvider, getModelsForProvider } from '../models';

function resolveGroqKey(overrideKey?: string): string {
  const key = overrideKey?.trim() || process.env.GROQ_API_KEY?.trim();
  if (!key) {
    throw new AIProviderError({
      code: 'INVALID_API_KEY',
      message:
        'Groq API key is not configured. Add GROQ_API_KEY on the server or provide your free Groq key in Settings.',
      provider: 'groq',
      retryable: false,
      statusCode: 401,
    });
  }
  return key;
}

function toChatMessages(messages: AIGenerationInput['messages']) {
  return messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));
}

export class GroqAdapter implements AIProviderAdapter {
  readonly providerId = 'groq' as const;

  async generateText(input: AIGenerationInput): Promise<string> {
    try {
      const apiKey = resolveGroqKey(input.apiKey);
      const groq = createGroq({ apiKey });
      const result = await generateText({
        model: groq(input.model || getDefaultModelForProvider('groq')),
        system: input.systemPrompt,
        messages: toChatMessages(input.messages),
        temperature: input.temperature ?? 0.2,
        maxOutputTokens: input.maxTokens ?? 4096,
        maxRetries: 1,
        abortSignal: input.signal,
        timeout: 45_000,
      });
      if (!result.text.trim()) {
        throw new AIProviderError({
          code: 'EMPTY_RESPONSE',
          message: 'Groq returned an empty response.',
          provider: 'groq',
          retryable: true,
          statusCode: 502,
        });
      }
      return result.text;
    } catch (error) {
      throw classifyProviderError('groq', error);
    }
  }

  async *streamText(input: AIGenerationInput): AsyncIterable<string> {
    try {
      const apiKey = resolveGroqKey(input.apiKey);
      const groq = createGroq({ apiKey });
      const result = streamText({
        model: groq(input.model || getDefaultModelForProvider('groq')),
        system: input.systemPrompt,
        messages: toChatMessages(input.messages),
        temperature: input.temperature ?? 0.2,
        maxOutputTokens: input.maxTokens ?? 4096,
        maxRetries: 1,
        abortSignal: input.signal,
        timeout: 60_000,
      });

      let emitted = false;
      for await (const chunk of result.textStream) {
        if (chunk) {
          emitted = true;
          yield chunk;
        }
      }
      if (!emitted) {
        throw new AIProviderError({
          code: 'EMPTY_RESPONSE',
          message: 'Groq stream completed with no output.',
          provider: 'groq',
          retryable: true,
          statusCode: 502,
        });
      }
    } catch (error) {
      throw classifyProviderError('groq', error);
    }
  }

  async generateStructuredOutput<T>(input: AIStructuredInput<T>): Promise<T> {
    const jsonInstruction = `${input.systemPrompt}\n\nCRITICAL: Respond ONLY with valid JSON matching the requested schema (${input.schemaName}). Do not include markdown commentary outside JSON.`;
    const firstRaw = await this.generateText({
      ...input,
      systemPrompt: jsonInstruction,
      temperature: input.temperature ?? 0.1,
    });

    try {
      return parseStructuredJson(firstRaw, input.schema, 'groq');
    } catch (firstErr) {
      const repairPrompt = `The previous output failed JSON/schema validation (${firstErr instanceof Error ? firstErr.message : 'invalid JSON'}). Return ONLY corrected valid JSON.\n\nPrevious output:\n${firstRaw.slice(0, 6000)}`;
      const repairedRaw = await this.generateText({
        ...input,
        systemPrompt: jsonInstruction,
        messages: [{ role: 'user', content: repairPrompt }],
        temperature: 0,
      });
      return parseStructuredJson(repairedRaw, input.schema, 'groq');
    }
  }

  async generateAgentResponse<T>(input: AIStructuredInput<T>): Promise<T> {
    return this.generateStructuredOutput(input);
  }

  async testConnection(options: {
    apiKey?: string;
    model?: string;
  }): Promise<AIConnectionTestResult> {
    const started = Date.now();
    try {
      const modelId = options.model || getDefaultModelForProvider('groq');
      await this.generateText({
        model: modelId,
        apiKey: options.apiKey,
        systemPrompt: 'Reply with OK.',
        messages: [{ role: 'user', content: 'ping' }],
        maxTokens: 16,
        temperature: 0,
      });
      return {
        connected: true,
        latencyMs: Date.now() - started,
        models: getModelsForProvider('groq'),
      };
    } catch (error) {
      const classified = classifyProviderError('groq', error);
      return {
        connected: false,
        latencyMs: Date.now() - started,
        models: getModelsForProvider('groq'),
        error: classified.message,
      };
    }
  }
}
