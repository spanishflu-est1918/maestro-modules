/**
 * Orchestrator Store
 *
 * Global store for workflow data per space.
 * Uses persistWithHistory for IndexedDB persistence with undo/redo support.
 */

import { useSnapshot } from 'valtio';
import { persistWithHistory } from '@/lib/persist-with-history';
import type { WorkflowStep } from '@/types';

/**
 * Workflow data for a single space
 */
interface SpaceWorkflow {
  steps: WorkflowStep[];
}

/**
 * Orchestrator store state
 */
interface OrchestratorState {
  /** Workflows keyed by spaceId */
  workflows: Record<string, SpaceWorkflow>;
}

// Create proxy with history (undo/redo) and IndexedDB persistence
const { history: orchestratorHistory } = await persistWithHistory<OrchestratorState>(
  {
    workflows: {},
  },
  'maestro-orchestrator',
  {
    debounceTime: 1000,
  }
);

export { orchestratorHistory };

// Getter that always returns current value
export const getOrchestratorStore = () => orchestratorHistory.value;

/**
 * Hook to get reactive orchestrator state
 */
export function useOrchestratorStore() {
  const { value } = useSnapshot(orchestratorHistory);
  return value;
}

// Convenience export for the raw store
export const orchestratorStore = orchestratorHistory.value;

/**
 * Orchestrator actions
 */
export const orchestratorActions = {
  /**
   * Get workflow steps for a space
   */
  getWorkflow(spaceId: string): WorkflowStep[] {
    const store = getOrchestratorStore();
    return store.workflows[spaceId]?.steps ?? [];
  },

  /**
   * Add a step to a space's workflow
   */
  addStep(spaceId: string, step: Omit<WorkflowStep, 'id'>): WorkflowStep {
    const store = getOrchestratorStore();
    const newStep: WorkflowStep = {
      ...step,
      id: crypto.randomUUID(),
    };

    if (!store.workflows[spaceId]) {
      store.workflows[spaceId] = { steps: [] };
    }
    store.workflows[spaceId].steps.push(newStep);

    return newStep;
  },

  /**
   * Update a step in a space's workflow
   */
  updateStep(spaceId: string, stepId: string, updates: Partial<Omit<WorkflowStep, 'id'>>): void {
    const store = getOrchestratorStore();
    const workflow = store.workflows[spaceId];
    if (!workflow) return;

    const stepIndex = workflow.steps.findIndex((s) => s.id === stepId);
    if (stepIndex === -1) return;

    workflow.steps[stepIndex] = { ...workflow.steps[stepIndex], ...updates };
  },

  /**
   * Remove a step from a space's workflow
   */
  removeStep(spaceId: string, stepId: string): void {
    const store = getOrchestratorStore();
    const workflow = store.workflows[spaceId];
    if (!workflow) return;

    // Remove the step
    workflow.steps = workflow.steps.filter((s) => s.id !== stepId);

    // Also remove this step from any dependsOn arrays
    workflow.steps = workflow.steps.map((step) => ({
      ...step,
      dependsOn: step.dependsOn?.filter((depId) => depId !== stepId),
    }));
  },

  /**
   * Reorder steps in a space's workflow
   */
  reorderSteps(spaceId: string, steps: WorkflowStep[]): void {
    const store = getOrchestratorStore();
    if (!store.workflows[spaceId]) {
      store.workflows[spaceId] = { steps: [] };
    }
    store.workflows[spaceId].steps = steps;
  },

  /**
   * Clear all steps from a space's workflow
   */
  clearWorkflow(spaceId: string): void {
    const store = getOrchestratorStore();
    if (store.workflows[spaceId]) {
      store.workflows[spaceId].steps = [];
    }
  },

  /**
   * Delete workflow data for a space (when space is deleted)
   */
  deleteWorkflow(spaceId: string): void {
    const store = getOrchestratorStore();
    delete store.workflows[spaceId];
  },
};
