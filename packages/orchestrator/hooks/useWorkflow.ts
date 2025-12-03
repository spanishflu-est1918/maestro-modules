/**
 * useWorkflow Hook
 * 
 * CRUD operations for workflow steps on a space.
 */

import { useCallback } from 'react';
import type { WorkflowStep } from '@/types';
import { getSpacesStore } from '@/stores/spaces.store';

interface UseWorkflowReturn {
  /** Get workflow steps for a space */
  getWorkflow: (spaceId: string) => WorkflowStep[];
  /** Add a step to the workflow */
  addStep: (spaceId: string, step: Omit<WorkflowStep, 'id'>) => WorkflowStep;
  /** Update a step */
  updateStep: (spaceId: string, stepId: string, updates: Partial<Omit<WorkflowStep, 'id'>>) => void;
  /** Remove a step */
  removeStep: (spaceId: string, stepId: string) => void;
  /** Reorder steps */
  reorderSteps: (spaceId: string, steps: WorkflowStep[]) => void;
  /** Clear all steps */
  clearWorkflow: (spaceId: string) => void;
}

export function useWorkflow(): UseWorkflowReturn {
  const getWorkflow = useCallback((spaceId: string): WorkflowStep[] => {
    const store = getSpacesStore();
    const _space = store.spaces[spaceId];
    // Note: workflow doesn't exist on Space type yet - returning empty array
    return []; // space?.workflow ?? [];
  }, []);

  const addStep = useCallback((spaceId: string, step: Omit<WorkflowStep, 'id'>): WorkflowStep => {
    const newStep: WorkflowStep = {
      ...step,
      id: crypto.randomUUID(),
    };

    // Note: workflow doesn't exist on Space type yet - commenting out for now
    // const store = getSpacesStore();
    // const space = store.spaces[spaceId];
    // if (space) {
    //   const workflow = space.workflow ?? [];
    //   spacesActions.updateSpace(spaceId, {
    //     workflow: [...workflow, newStep],
    //   });
    // }
    console.log('[useWorkflow] addStep called (not implemented):', spaceId, newStep);

    return newStep;
  }, []);
  
  const updateStep = useCallback((
    spaceId: string,
    stepId: string,
    updates: Partial<Omit<WorkflowStep, 'id'>>
  ): void => {
    // Note: workflow doesn't exist on Space type yet - commenting out for now
    // const store = getSpacesStore();
    // const space = store.spaces[spaceId];
    // if (!space?.workflow) return;
    //
    // const workflow = space.workflow.map(step =>
    //   step.id === stepId ? { ...step, ...updates } : step
    // );
    //
    // spacesActions.updateSpace(spaceId, { workflow });
    console.log('[useWorkflow] updateStep called (not implemented):', spaceId, stepId, updates);
  }, []);
  
  const removeStep = useCallback((spaceId: string, stepId: string): void => {
    // Note: workflow doesn't exist on Space type yet - commenting out for now
    // const store = getSpacesStore();
    // const space = store.spaces[spaceId];
    // if (!space?.workflow) return;
    //
    // // Remove the step
    // const workflow = space.workflow.filter(step => step.id !== stepId);
    //
    // // Also remove this step from any dependsOn arrays
    // const cleanedWorkflow = workflow.map(step => ({
    //   ...step,
    //   dependsOn: step.dependsOn?.filter(depId => depId !== stepId),
    // }));
    //
    // spacesActions.updateSpace(spaceId, { workflow: cleanedWorkflow });
    console.log('[useWorkflow] removeStep called (not implemented):', spaceId, stepId);
  }, []);
  
  const reorderSteps = useCallback((spaceId: string, steps: WorkflowStep[]): void => {
    // Note: workflow doesn't exist on Space type yet - commenting out for now
    // spacesActions.updateSpace(spaceId, { workflow: steps });
    console.log('[useWorkflow] reorderSteps called (not implemented):', spaceId, steps.length);
  }, []);

  const clearWorkflow = useCallback((spaceId: string): void => {
    // Note: workflow doesn't exist on Space type yet - commenting out for now
    // spacesActions.updateSpace(spaceId, { workflow: [] });
    console.log('[useWorkflow] clearWorkflow called (not implemented):', spaceId);
  }, []);
  
  return {
    getWorkflow,
    addStep,
    updateStep,
    removeStep,
    reorderSteps,
    clearWorkflow,
  };
}


