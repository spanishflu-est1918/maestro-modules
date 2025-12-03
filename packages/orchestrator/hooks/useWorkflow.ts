/**
 * useWorkflow Hook
 *
 * CRUD operations for workflow steps on a space.
 * Uses the orchestrator module's own store for persistence.
 */

import { useCallback } from 'react';
import type { WorkflowStep } from '@/types';
import { useOrchestratorStore, orchestratorActions } from '../store';

interface UseWorkflowReturn {
  /** Workflow steps for the space (reactive) */
  steps: WorkflowStep[];
  /** Add a step to the workflow */
  addStep: (step: Omit<WorkflowStep, 'id'>) => WorkflowStep;
  /** Update a step */
  updateStep: (stepId: string, updates: Partial<Omit<WorkflowStep, 'id'>>) => void;
  /** Remove a step */
  removeStep: (stepId: string) => void;
  /** Reorder steps */
  reorderSteps: (steps: WorkflowStep[]) => void;
  /** Clear all steps */
  clearWorkflow: () => void;
}

export function useWorkflow(spaceId: string): UseWorkflowReturn {
  const state = useOrchestratorStore();
  // Cast to mutable - the snapshot is readonly but we return a copy for consumers
  const steps = (state.workflows[spaceId]?.steps ?? []) as WorkflowStep[];

  const addStep = useCallback((step: Omit<WorkflowStep, 'id'>): WorkflowStep => {
    return orchestratorActions.addStep(spaceId, step);
  }, [spaceId]);

  const updateStep = useCallback((
    stepId: string,
    updates: Partial<Omit<WorkflowStep, 'id'>>
  ): void => {
    orchestratorActions.updateStep(spaceId, stepId, updates);
  }, [spaceId]);

  const removeStep = useCallback((stepId: string): void => {
    orchestratorActions.removeStep(spaceId, stepId);
  }, [spaceId]);

  const reorderSteps = useCallback((newSteps: WorkflowStep[]): void => {
    orchestratorActions.reorderSteps(spaceId, newSteps);
  }, [spaceId]);

  const clearWorkflow = useCallback((): void => {
    orchestratorActions.clearWorkflow(spaceId);
  }, [spaceId]);

  return {
    steps,
    addStep,
    updateStep,
    removeStep,
    reorderSteps,
    clearWorkflow,
  };
}


