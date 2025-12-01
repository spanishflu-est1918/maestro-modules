/**
 * useWorkflow Hook
 * 
 * CRUD operations for workflow steps on a space.
 */

import { useCallback } from 'react';
import type { WorkflowStep } from '@/types';
import { getSpacesStore, spacesActions } from '@/stores/spaces.store';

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
    const space = store.spaces.find(s => s.id === spaceId);
    return space?.workflow ?? [];
  }, []);
  
  const addStep = useCallback((spaceId: string, step: Omit<WorkflowStep, 'id'>): WorkflowStep => {
    const newStep: WorkflowStep = {
      ...step,
      id: crypto.randomUUID(),
    };
    
    const store = getSpacesStore();
    const space = store.spaces.find(s => s.id === spaceId);
    if (space) {
      const workflow = space.workflow ?? [];
      spacesActions.updateSpace(spaceId, {
        workflow: [...workflow, newStep],
      });
    }
    
    return newStep;
  }, []);
  
  const updateStep = useCallback((
    spaceId: string, 
    stepId: string, 
    updates: Partial<Omit<WorkflowStep, 'id'>>
  ): void => {
    const store = getSpacesStore();
    const space = store.spaces.find(s => s.id === spaceId);
    if (!space?.workflow) return;
    
    const workflow = space.workflow.map(step =>
      step.id === stepId ? { ...step, ...updates } : step
    );
    
    spacesActions.updateSpace(spaceId, { workflow });
  }, []);
  
  const removeStep = useCallback((spaceId: string, stepId: string): void => {
    const store = getSpacesStore();
    const space = store.spaces.find(s => s.id === spaceId);
    if (!space?.workflow) return;
    
    // Remove the step
    const workflow = space.workflow.filter(step => step.id !== stepId);
    
    // Also remove this step from any dependsOn arrays
    const cleanedWorkflow = workflow.map(step => ({
      ...step,
      dependsOn: step.dependsOn?.filter(depId => depId !== stepId),
    }));
    
    spacesActions.updateSpace(spaceId, { workflow: cleanedWorkflow });
  }, []);
  
  const reorderSteps = useCallback((spaceId: string, steps: WorkflowStep[]): void => {
    spacesActions.updateSpace(spaceId, { workflow: steps });
  }, []);
  
  const clearWorkflow = useCallback((spaceId: string): void => {
    spacesActions.updateSpace(spaceId, { workflow: [] });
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


