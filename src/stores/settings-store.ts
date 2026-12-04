import { create } from 'zustand';
import type { AIProviderId, AIProviderStatus } from '@/types/ai';
import type { AppSettings } from '@/types/settings';
import { DEFAULT_SETTINGS, localSettingsRepo } from '@/lib/storage/local-repositories';

interface SettingsState {
  settings: AppSettings;
  providerStatuses: AIProviderStatus[];
  isLoaded: boolean;
  isTestingProvider: AIProviderId | null;

  loadSettings: () => Promise<AppSettings>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  refreshProviderStatuses: () => Promise<AIProviderStatus[]>;
  testProvider: (provider: AIProviderId, model?: string) => Promise<AIProviderStatus>;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  providerStatuses: [],
  isLoaded: false,
  isTestingProvider: null,

  async loadSettings() {
    const settings = await localSettingsRepo.get();
    set({ settings, isLoaded: true });
    return settings;
  },

  async updateSettings(patch) {
    const settings = await localSettingsRepo.save(patch);
    set({ settings });
    return settings;
  },

  async refreshProviderStatuses() {
    const { settings } = get();
    const headers: Record<string, string> = {};
    if (settings.localByokKeys.gemini) {
      headers['x-gemini-key'] = settings.localByokKeys.gemini;
    }
    if (settings.localByokKeys.groq) {
      headers['x-groq-key'] = settings.localByokKeys.groq;
    }
    if (settings.ollamaBaseUrl) {
      headers['x-ollama-url'] = settings.ollamaBaseUrl;
    }

    const res = await fetch('/api/ai/providers', { headers });
    if (!res.ok) {
      return get().providerStatuses;
    }
    const data = (await res.json()) as { providers: AIProviderStatus[] };
    set({ providerStatuses: data.providers });
    return data.providers;
  },

  async testProvider(provider, model) {
    const { settings } = get();
    set({ isTestingProvider: provider });
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (provider === 'gemini' && settings.localByokKeys.gemini) {
        headers['x-gemini-key'] = settings.localByokKeys.gemini;
      }
      if (provider === 'groq' && settings.localByokKeys.groq) {
        headers['x-groq-key'] = settings.localByokKeys.groq;
      }

      const res = await fetch('/api/ai/test', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          provider,
          model,
          baseUrl: provider === 'ollama' ? settings.ollamaBaseUrl : undefined,
        }),
      });
      const status = (await res.json()) as AIProviderStatus;
      set((state) => ({
        providerStatuses: state.providerStatuses.some((p) => p.provider === provider)
          ? state.providerStatuses.map((p) => (p.provider === provider ? status : p))
          : [...state.providerStatuses, status],
        isTestingProvider: null,
      }));
      return status;
    } catch (error) {
      set({ isTestingProvider: null });
      throw error;
    }
  },
}));
