export const DECISION_CATEGORIES = [
  'Architecture',
  'Database',
  'Frontend',
  'Backend',
  'API',
  'Security',
  'Performance',
  'Dependencies',
  'Design',
  'Business Logic',
] as const;

export type DecisionCategory = (typeof DECISION_CATEGORIES)[number];

export const DECISION_STATUSES = ['proposed', 'accepted', 'superseded', 'rejected'] as const;

export type DecisionStatus = (typeof DECISION_STATUSES)[number];

export type DecisionSource = 'manual' | 'agent' | 'intent' | 'chat';

export interface DecisionMemory {
  id: string;
  projectId: string;
  title: string;
  context: string;
  decision: string;
  rationale: string;
  alternatives: string[];
  consequences: string[];
  affectedFiles: string[];
  category: DecisionCategory;
  status: DecisionStatus;
  source: DecisionSource;
  projectVersion?: string;
  supersededById?: string;
  createdAt: number;
  updatedAt: number;
}

export interface DecisionConflict {
  decisionId: string;
  decisionTitle: string;
  originalDecision: string;
  originalRationale: string;
  proposedChange: string;
  affectedFiles: string[];
  consequences: string[];
  severity: 'high' | 'medium';
  resolution?: 'pending' | 'preserve' | 'supersede';
}

export interface DecisionSuggestion {
  id: string;
  projectId: string;
  title: string;
  context: string;
  decision: string;
  rationale: string;
  alternatives: string[];
  consequences: string[];
  affectedFiles: string[];
  category: DecisionCategory;
  source: DecisionSource;
  createdAt: number;
}
