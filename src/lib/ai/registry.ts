import type { AIProviderId, AIProviderStatus } from '@/types/ai';
import type { AIProviderAdapter } from './adapter';
import { GeminiAdapter } from './adapters/gemini-adapter';
import { GroqAdapter } from './adapters/groq-adapter';
import { OllamaAdapter } from './adapters/ollama-adapter';
import { getModelsForProvider, getProviderDisplayName } from './models';

const adapters: Record<AIProviderId, AIProviderAdapter> = {
  gemini: new GeminiAdapter(),
  groq: new GroqAdapter(),
  ollama: new OllamaAdapter(),
};

export function getAIAdapter(provider: AIProviderId): AIProviderAdapter {
  return adapters[provider];
}

export function extractProviderCredentialsFromHeaders(
  headers: Headers,
  provider: AIProviderId,
): { apiKey?: string; baseUrl?: string } {
  if (provider === 'gemini') {
    return { apiKey: headers.get('x-gemini-key')?.trim() || undefined };
  }
  if (provider === 'groq') {
    return { apiKey: headers.get('x-groq-key')?.trim() || undefined };
  }
  return { baseUrl: headers.get('x-ollama-url')?.trim() || undefined };
}

export async function getAllProviderStatuses(headers?: Headers): Promise<AIProviderStatus[]> {
  const byokGemini = headers?.get('x-gemini-key')?.trim();
  const byokGroq = headers?.get('x-groq-key')?.trim();
  const ollamaUrl = headers?.get('x-ollama-url')?.trim() || process.env.OLLAMA_BASE_URL?.trim();

  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim() || byokGemini);
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim() || byokGroq);

  const ollamaCheck = await adapters.ollama.testConnection({ baseUrl: ollamaUrl });

  return [
    {
      provider: 'gemini',
      label: getProviderDisplayName('gemini'),
      configured: geminiConfigured,
      connected: geminiConfigured,
      source: process.env.GEMINI_API_KEY?.trim()
        ? 'server-env'
        : byokGemini
          ? 'client-byok'
          : 'unconfigured',
      models: getModelsForProvider('gemini'),
      checkedAt: Date.now(),
    },
    {
      provider: 'groq',
      label: getProviderDisplayName('groq'),
      configured: groqConfigured,
      connected: groqConfigured,
      source: process.env.GROQ_API_KEY?.trim()
        ? 'server-env'
        : byokGroq
          ? 'client-byok'
          : 'unconfigured',
      models: getModelsForProvider('groq'),
      checkedAt: Date.now(),
    },
    {
      provider: 'ollama',
      label: getProviderDisplayName('ollama'),
      configured: true,
      connected: ollamaCheck.connected,
      source: 'local-url',
      models: ollamaCheck.models ?? getModelsForProvider('ollama'),
      error: ollamaCheck.connected ? undefined : ollamaCheck.error,
      checkedAt: Date.now(),
    },
  ];
}
