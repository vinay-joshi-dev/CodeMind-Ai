import type { AIProviderId } from './ai';

export type SidebarTab =
  | 'explorer'
  | 'search'
  | 'assistant'
  | 'intent'
  | 'memory'
  | 'history'
  | 'settings';

export type BottomPanelTab = 'terminal' | 'problems' | 'output' | 'preview' | 'logs';

export interface EditorPreferences {
  fontSize: number;
  tabSize: number;
  minimap: boolean;
  wordWrap: 'on' | 'off';
  lineNumbers: 'on' | 'off';
  autoSave: boolean;
  formatOnSave: boolean;
}

export interface AppSettings {
  id: 'default';
  preferredProvider: AIProviderId;
  preferredModel: string;
  ollamaBaseUrl: string;
  localByokKeys: Partial<Record<'gemini' | 'groq', string>>;
  editor: EditorPreferences;
  privacy: {
    allowCloudSync: boolean;
    sendSelectedCodeOnlyWhenAvailable: boolean;
  };
  updatedAt: number;
}
