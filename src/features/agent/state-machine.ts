import type { AgentState } from '@/types/agent';

const ALLOWED_TRANSITIONS: Record<AgentState, AgentState[]> = {
  IDLE: ['UNDERSTANDING', 'CANCELLED'],
  UNDERSTANDING: ['PLANNING', 'FAILED', 'CANCELLED'],
  PLANNING: ['WAITING_FOR_APPROVAL', 'COMPLETED', 'FAILED', 'CANCELLED'],
  WAITING_FOR_APPROVAL: ['EDITING', 'COMPLETED', 'CANCELLED', 'FAILED'],
  EDITING: ['VALIDATING', 'COMPLETED', 'FAILED', 'CANCELLED'],
  VALIDATING: ['COMPLETED', 'FAILED', 'CANCELLED'],
  COMPLETED: ['IDLE', 'UNDERSTANDING'],
  FAILED: ['IDLE', 'UNDERSTANDING'],
  CANCELLED: ['IDLE', 'UNDERSTANDING'],
};

export function canTransitionAgentState(from: AgentState, to: AgentState): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertAgentTransition(from: AgentState, to: AgentState): AgentState {
  if (!canTransitionAgentState(from, to)) {
    throw new Error(`Invalid Agent state transition: ${from} -> ${to}`);
  }
  return to;
}
