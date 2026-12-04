import type { AIProviderId, AIProviderModel } from '@/types/ai';

export const PROVIDER_MODELS: Record<AIProviderId, AIProviderModel[]> = {
  gemini: [
    {
      id: 'gemini-3.5-flash-lite',
      name: 'Gemini 3.5 Flash Lite',
      provider: 'gemini',
      contextWindow: 1_000_000,
      supportsStructuredOutput: true,
      supportsTools: true,
      isFreeTier: true,
      description: 'Recommended fast coding and structured output model on Google AI Studio free tier.',
    },
    {
      id: 'gemini-3.5-flash',
      name: 'Gemini 3.5 Flash',
      provider: 'gemini',
      contextWindow: 1_000_000,
      supportsStructuredOutput: true,
      supportsTools: true,
      isFreeTier: true,
      description: 'Balanced reasoning and coding model on Google AI Studio.',
    },
    {
      id: 'gemini-3.8-flash',
      name: 'Gemini 3.8 Flash',
      provider: 'gemini',
      contextWindow: 1_000_000,
      supportsStructuredOutput: true,
      supportsTools: true,
      isFreeTier: true,
      description: 'Latest Gemini Flash model for complex multi-file tasks.',
    },
  ],
  groq: [
    {
      id: 'llama-3.3-70b-versatile',
      name: 'Llama 3.3 70B Versatile',
      provider: 'groq',
      contextWindow: 128_000,
      supportsStructuredOutput: true,
      supportsTools: true,
      isFreeTier: true,
      description: 'High-capability open-weights model on Groq free tier.',
    },
    {
      id: 'llama-3.1-8b-instant',
      name: 'Llama 3.1 8B Instant',
      provider: 'groq',
      contextWindow: 128_000,
      supportsStructuredOutput: true,
      supportsTools: true,
      isFreeTier: true,
      description: 'Ultra-low-latency model for fast edits and Q&A.',
    },
    {
      id: 'qwen/qwen3-32b',
      name: 'Qwen 3 32B',
      provider: 'groq',
      contextWindow: 131_072,
      supportsStructuredOutput: true,
      supportsTools: true,
      isFreeTier: true,
      description: 'Strong code reasoning model hosted on Groq.',
    },
  ],
  ollama: [
    {
      id: 'qwen2.5-coder:7b',
      name: 'Qwen 2.5 Coder 7B (Local)',
      provider: 'ollama',
      contextWindow: 32_768,
      supportsStructuredOutput: true,
      supportsTools: true,
      isFreeTier: true,
      description: 'Local open-source coding model via Ollama.',
    },
    {
      id: 'llama3.2',
      name: 'Llama 3.2 (Local)',
      provider: 'ollama',
      contextWindow: 128_000,
      supportsStructuredOutput: true,
      supportsTools: true,
      isFreeTier: true,
      description: 'General-purpose local Ollama model.',
    },
    {
      id: 'deepseek-coder-v2',
      name: 'DeepSeek Coder V2 (Local)',
      provider: 'ollama',
      contextWindow: 65_536,
      supportsStructuredOutput: true,
      supportsTools: true,
      isFreeTier: true,
      description: 'Local multi-language coding specialist via Ollama.',
    },
  ],
};

export function getModelsForProvider(provider: AIProviderId): AIProviderModel[] {
  return PROVIDER_MODELS[provider] ?? [];
}

export function getDefaultModelForProvider(provider: AIProviderId): string {
  return PROVIDER_MODELS[provider]?.[0]?.id ?? 'gemini-3.5-flash-lite';
}

export function getProviderDisplayName(provider: AIProviderId): string {
  switch (provider) {
    case 'gemini':
      return 'Google Gemini (Free Tier)';
    case 'groq':
      return 'Groq Cloud (Free Tier)';
    case 'ollama':
      return 'Ollama (Local)';
  }
}
