/**
 * useWorkflowExecution Hook
 * 
 * React hook for executing workflows with state management.
 */

import { useState, useCallback, useRef } from 'react';
import type { WorkflowStep, WorkflowExecutionState } from '../types';
import { WorkflowExecutor } from '../executor';

interface UseWorkflowExecutionOptions {
  spaceId: string;
  repoPath?: string;
}

interface UseWorkflowExecutionReturn {
  /** Current execution state */
  state: WorkflowExecutionState;
  /** Start executing the workflow */
  start: (steps: WorkflowStep[]) => Promise<void>;
  /** Continue after interactive pause */
  continue: () => void;
  /** Cancel the workflow */
  cancel: () => void;
  /** Whether workflow is currently running */
  isRunning: boolean;
  /** Whether workflow is paused for interaction */
  isPaused: boolean;
  /** Get terminals spawned by the last run */
  getSpawnedTerminals: () => string[];
}

export function useWorkflowExecution(
  options: UseWorkflowExecutionOptions
): UseWorkflowExecutionReturn {
  const { spaceId, repoPath } = options;
  
  const [state, setState] = useState<WorkflowExecutionState>({ status: 'idle' });
  const executorRef = useRef<WorkflowExecutor | null>(null);
  
  const start = useCallback(async (steps: WorkflowStep[]) => {
    // Cancel any existing execution
    if (executorRef.current) {
      executorRef.current.cancel();
    }
    
    const executor = new WorkflowExecutor({
      spaceId,
      steps,
      repoPath,
      onStateChange: setState,
    });
    
    executorRef.current = executor;
    
    await executor.execute();
  }, [spaceId, repoPath]);
  
  const continueWorkflow = useCallback(() => {
    executorRef.current?.continue();
  }, []);
  
  const cancel = useCallback(() => {
    executorRef.current?.cancel();
    setState({ status: 'idle' });
  }, []);
  
  const getSpawnedTerminals = useCallback(() => {
    return executorRef.current?.getSpawnedTerminals() ?? [];
  }, []);
  
  return {
    state,
    start,
    continue: continueWorkflow,
    cancel,
    isRunning: state.status === 'running',
    isPaused: state.status === 'paused',
    getSpawnedTerminals,
  };
}


