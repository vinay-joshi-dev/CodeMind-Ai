import { createGoogleGenerativeAI } from '@ai-sdk/google';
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

function resolveGeminiKey(overrideKey?: string): string {
  const key = overrideKey?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new AIProviderError({
      code: 'INVALID_API_KEY',
      message:
        'Gemini API key is not configured. Add GEMINI_API_KEY on the server or provide your free Google AI Studio key in Settings.',
      provider: 'gemini',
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

export class GeminiAdapter implements AIProviderAdapter {
  readonly providerId = 'gemini' as const;

  async generateText(input: AIGenerationInput): Promise<string> {
    try {
      const apiKey = resolveGeminiKey(input.apiKey);
      const google = createGoogleGenerativeAI({ apiKey });
      const result = await generateText({
        model: google(input.model || getDefaultModelForProvider('gemini')),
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
          message: 'Gemini returned an empty response.',
          provider: 'gemini',
          retryable: true,
          statusCode: 502,
        });
      }
      return result.text;
    } catch (error) {
      throw classifyProviderError('gemini', error);
    }
  }

  async *streamText(input: AIGenerationInput): AsyncIterable<string> {
    try {
      const apiKey = resolveGeminiKey(input.apiKey);
      const google = createGoogleGenerativeAI({ apiKey });
      const result = streamText({
        model: google(input.model || getDefaultModelForProvider('gemini')),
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
          message: 'Gemini stream completed with no output.',
          provider: 'gemini',
          retryable: true,
          statusCode: 502,
        });
      }
    } catch (error) {
      throw classifyProviderError('gemini', error);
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
      return parseStructuredJson(firstRaw, input.schema, 'gemini');
    } catch (firstErr) {
      // Single repair pass for malformed JSON
      const repairPrompt = `The previous output failed JSON/schema validation (${firstErr instanceof Error ? firstErr.message : 'invalid JSON'}). Return ONLY corrected valid JSON.\n\nPrevious output:\n${firstRaw.slice(0, 6000)}`;
      const repairedRaw = await this.generateText({
        ...input,
        systemPrompt: jsonInstruction,
        messages: [{ role: 'user', content: repairPrompt }],
        temperature: 0,
      });
      return parseStructuredJson(repairedRaw, input.schema, 'gemini');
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
      const modelId = options.model || getDefaultModelForProvider('gemini');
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
        models: getModelsForProvider('gemini'),
      };
    } catch (error) {
      const classified = classifyProviderError('gemini', error);
      return {
        connected: false,
        latencyMs: Date.now() - started,
        models: getModelsForProvider('gemini'),
        error: classified.message,
      };
    }
  }
}
