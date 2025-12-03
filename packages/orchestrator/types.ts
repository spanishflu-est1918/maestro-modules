/**
 * Orchestrator Module Types
 * 
 * Re-exports core types and defines module-specific types.
 */

import type {
  WorkflowStep,
  WorkflowStepType,
  DockerStepConfig,
  TerminalStepConfig,
  WorkflowExecutionState,
} from '@/types';

// Re-export core types from shared types
export type {
  WorkflowStep,
  WorkflowStepType,
  DockerStepConfig,
  TerminalStepConfig,
  WorkflowExecutionState,
};

/**
 * Runtime state for workflow execution
 */
export interface WorkflowRunState {
  /** Current execution state */
  state: WorkflowExecutionState;
  /** Terminal tab IDs spawned during this run */
  spawnedTerminals: string[];
  /** Steps that failed (for partial completion) */
  failedSteps: string[];
}

/**
 * Step executor function signature
 */
export type StepExecutor<T = unknown> = (
  config: T,
  context: StepExecutionContext
) => Promise<StepExecutionResult>;

/**
 * Context passed to step executors
 */
export interface StepExecutionContext {
  /** Space ID */
  spaceId: string;
  /** Step being executed */
  step: WorkflowStep;
  /** Emit progress/status updates */
  emit: (event: WorkflowEvent) => void;
  /** Connected repo path (for cwd resolution) */
  repoPath?: string;
}

/**
 * Result from a step execution
 */
export interface StepExecutionResult {
  success: boolean;
  /** For terminal steps, the spawned terminal ID */
  terminalId?: string;
  /** Error message if failed */
  error?: string;
  /** Whether to pause for user interaction */
  pauseForInteraction?: boolean;
}

/**
 * Events emitted during workflow execution
 */
export type WorkflowEvent =
  | { type: 'step-started'; stepId: string }
  | { type: 'step-completed'; stepId: string; terminalId?: string }
  | { type: 'step-failed'; stepId: string; error: string }
  | { type: 'paused'; stepId: string; reason: 'interactive' }
  | { type: 'resumed' }
  | { type: 'completed' }
  | { type: 'cancelled' };

/**
 * Step type registration
 */
export interface StepTypeDefinition<T = unknown> {
  /** Step type ID */
  type: string;
  /** Display name */
  name: string;
  /** Lucide icon name */
  icon: string;
  /** Execute the step */
  execute: StepExecutor<T>;
  /** Validate config before execution */
  validate: (config: T) => { valid: boolean; error?: string };
}


