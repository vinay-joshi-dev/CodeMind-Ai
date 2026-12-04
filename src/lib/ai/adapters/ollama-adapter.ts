import type { AIProviderModel } from '@/types/ai';
import type {
  AIConnectionTestResult,
  AIGenerationInput,
  AIProviderAdapter,
  AIStructuredInput,
} from '../adapter';
import { AIProviderError, classifyProviderError } from '../errors';
import { parseStructuredJson } from '../json-parser';
import { getDefaultModelForProvider, getModelsForProvider } from '../models';

function resolveOllamaUrl(overrideUrl?: string): string {
  const raw = overrideUrl?.trim() || process.env.OLLAMA_BASE_URL?.trim() || 'http://localhost:11434';
  return raw.replace(/\/+$/, '');
}

export class OllamaAdapter implements AIProviderAdapter {
  readonly providerId = 'ollama' as const;

  async generateText(input: AIGenerationInput): Promise<string> {
    const baseUrl = resolveOllamaUrl(input.baseUrl);
    const model = input.model || getDefaultModelForProvider('ollama');
    try {
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: input.signal ?? AbortSignal.timeout(60_000),
        body: JSON.stringify({
          model,
          stream: false,
          options: {
            temperature: input.temperature ?? 0.2,
            num_predict: input.maxTokens ?? 4096,
          },
          messages: [
            { role: 'system', content: input.systemPrompt },
            ...input.messages.filter((m) => m.role !== 'system'),
          ],
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`${res.status} ${res.statusText}: ${body}`);
      }

      const data = (await res.json()) as { message?: { content?: string } };
      const text = data.message?.content ?? '';
      if (!text.trim()) {
        throw new AIProviderError({
          code: 'EMPTY_RESPONSE',
          message: 'Ollama returned an empty response.',
          provider: 'ollama',
          retryable: true,
          statusCode: 502,
        });
      }
      return text;
    } catch (error) {
      throw classifyProviderError('ollama', error);
    }
  }

  async *streamText(input: AIGenerationInput): AsyncIterable<string> {
    const baseUrl = resolveOllamaUrl(input.baseUrl);
    const model = input.model || getDefaultModelForProvider('ollama');
    try {
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: input.signal ?? AbortSignal.timeout(90_000),
        body: JSON.stringify({
          model,
          stream: true,
          options: {
            temperature: input.temperature ?? 0.2,
            num_predict: input.maxTokens ?? 4096,
          },
          messages: [
            { role: 'system', content: input.systemPrompt },
            ...input.messages.filter((m) => m.role !== 'system'),
          ],
        }),
      });

      if (!res.ok || !res.body) {
        const body = await res.text().catch(() => '');
        throw new Error(`${res.status} ${res.statusText}: ${body}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let emitted = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const chunk = JSON.parse(line) as { message?: { content?: string } };
            const content = chunk.message?.content;
            if (content) {
              emitted = true;
              yield content;
            }
          } catch {
            // Skip partial NDJSON line
          }
        }
      }

      if (!emitted) {
        throw new AIProviderError({
          code: 'EMPTY_RESPONSE',
          message: 'Ollama stream finished without producing tokens.',
          provider: 'ollama',
          retryable: true,
          statusCode: 502,
        });
      }
    } catch (error) {
      throw classifyProviderError('ollama', error);
    }
  }

  async generateStructuredOutput<T>(input: AIStructuredInput<T>): Promise<T> {
    const jsonInstruction = `${input.systemPrompt}\n\nCRITICAL: Respond ONLY with valid JSON matching schema (${input.schemaName}). No surrounding prose.`;
    const raw = await this.generateText({
      ...input,
      systemPrompt: jsonInstruction,
      temperature: input.temperature ?? 0.1,
    });
    return parseStructuredJson(raw, input.schema, 'ollama');
  }

  async generateAgentResponse<T>(input: AIStructuredInput<T>): Promise<T> {
    return this.generateStructuredOutput(input);
  }

  async testConnection(options: { baseUrl?: string }): Promise<AIConnectionTestResult> {
    const started = Date.now();
    const baseUrl = resolveOllamaUrl(options.baseUrl);
    try {
      const res = await fetch(`${baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as { models?: Array<{ name: string }> };
      const discovered: AIProviderModel[] = (data.models ?? []).map((m) => ({
        id: m.name,
        name: `${m.name} (Local)`,
        provider: 'ollama',
        contextWindow: 32_768,
        supportsStructuredOutput: true,
        supportsTools: true,
        isFreeTier: true,
        description: 'Installed local Ollama model.',
      }));

      return {
        connected: true,
        latencyMs: Date.now() - started,
        models: discovered.length > 0 ? discovered : getModelsForProvider('ollama'),
      };
    } catch (error) {
      const classified = classifyProviderError('ollama', error);
      return {
        connected: false,
        latencyMs: Date.now() - started,
        models: getModelsForProvider('ollama'),
        error: classified.message,
      };
    }
  }
}
