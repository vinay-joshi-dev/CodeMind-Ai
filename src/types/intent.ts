export type IntentPlanStatus = 'draft' | 'approved' | 'rejected' | 'converted';

export type IntentComplexity = 'low' | 'medium' | 'high';

export interface IntentStep {
  id: string;
  title: string;
  description: string;
  targetFiles: string[];
}

export interface IntentRisk {
  title: string;
  severity: 'low' | 'medium' | 'high';
  mitigation: string;
}

export interface IntentPlan {
  id: string;
  projectId: string;
  prompt: string;
  detectedIntent: string;
  desiredOutcome: string;
  existingImplementation: string;
  potentialProblems: string[];
  proposedSolution: string;
  filesAffected: string[];
  implementationSteps: IntentStep[];
  complexity: IntentComplexity;
  risks: IntentRisk[];
  dependencies: string[];
  clarifyingQuestions: string[];
  validationStrategy: string;
  status: IntentPlanStatus;
  linkedAgentTaskId?: string;
  createdAt: number;
  updatedAt: number;
}
