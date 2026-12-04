export const EXPLANATION_MODES = [
  { id: 'simple', label: 'Simple Explanation', description: 'Clear high-level overview of purpose and behavior' },
  { id: 'line-by-line', label: 'Line-by-Line', description: 'Walkthrough of each line or block in sequence' },
  { id: 'execution-flow', label: 'Execution Flow', description: 'Control flow, state transitions, and async paths' },
  { id: 'architecture', label: 'Architecture', description: 'Component/module role, boundaries, and dependencies' },
  { id: 'complexity', label: 'Complexity Analysis', description: 'Time, space, and rendering/query cost analysis' },
  { id: 'potential-bugs', label: 'Potential Bugs', description: 'Edge cases, race conditions, and failure modes' },
  { id: 'optimization', label: 'Code Optimization', description: 'Concrete performance and memory improvements' },
  { id: 'best-practices', label: 'Best Practices', description: 'Type safety, security, maintainability, and conventions' },
] as const;

export type ExplanationMode = (typeof EXPLANATION_MODES)[number]['id'];

export interface ExplanationFollowUp {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
}

export interface ExplanationSession {
  id: string;
  projectId: string;
  filePath: string;
  selectedCode: string;
  mode: ExplanationMode;
  explanation: string;
  followUps: ExplanationFollowUp[];
  createdAt: number;
}
