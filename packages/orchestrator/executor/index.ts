/**
 * Workflow Executor
 * 
 * DAG-based executor that runs workflow steps with dependency resolution.
 * Steps with the same dependencies run in parallel.
 */

import type { WorkflowStep, WorkflowExecutionState } from '@/types';
import type { WorkflowEvent, WorkflowRunState, StepExecutionContext } from '../types';
import { getStepType } from '../step-registry';
import { EventEmitter } from 'eventemitter3';

export interface WorkflowExecutorOptions {
  spaceId: string;
  steps: WorkflowStep[];
  repoPath?: string;
  onStateChange: (state: WorkflowExecutionState) => void;
}

export class WorkflowExecutor extends EventEmitter<{
  event: (event: WorkflowEvent) => void;
  stateChange: (state: WorkflowExecutionState) => void;
}> {
  private spaceId: string;
  private steps: WorkflowStep[];
  private repoPath?: string;
  private onStateChange: (state: WorkflowExecutionState) => void;
  
  private completed = new Set<string>();
  private running = new Set<string>();
  private failed = new Map<string, string>(); // stepId -> error
  private spawnedTerminals: string[] = [];
  
  private isPaused = false;
  private pausedStepId: string | null = null;
  private continueResolver: (() => void) | null = null;
  private isCancelled = false;
  
  constructor(options: WorkflowExecutorOptions) {
    super();
    this.spaceId = options.spaceId;
    this.steps = options.steps;
    this.repoPath = options.repoPath;
    this.onStateChange = options.onStateChange;
  }
  
  /**
   * Validate all steps before execution
   */
  validate(): { valid: boolean; errors: Array<{ stepId: string; error: string }> } {
    const errors: Array<{ stepId: string; error: string }> = [];
    
    for (const step of this.steps) {
      const stepType = getStepType(step.type);
      
      if (!stepType) {
        errors.push({ stepId: step.id, error: `Unknown step type: ${step.type}` });
        continue;
      }
      
      const validation = stepType.validate(step.config);
      if (!validation.valid) {
        errors.push({ stepId: step.id, error: validation.error || 'Invalid configuration' });
      }
      
      // Validate dependencies exist
      for (const depId of step.dependsOn || []) {
        if (!this.steps.find(s => s.id === depId)) {
          errors.push({ stepId: step.id, error: `Dependency not found: ${depId}` });
        }
      }
    }
    
    return { valid: errors.length === 0, errors };
  }
  
  /**
   * Execute the workflow
   */
  async execute(): Promise<WorkflowRunState> {
    // Validate first
    const validation = this.validate();
    if (!validation.valid) {
      const firstError = validation.errors[0];
      this.updateState({
        status: 'error',
        failedStep: firstError.stepId,
        message: firstError.error,
        completed: [],
      });
      return {
        state: { status: 'error', failedStep: firstError.stepId, message: firstError.error, completed: [] },
        spawnedTerminals: [],
        failedSteps: validation.errors.map(e => e.stepId),
      };
    }
    
    // Reset state
    this.completed.clear();
    this.running.clear();
    this.failed.clear();
    this.spawnedTerminals = [];
    this.isPaused = false;
    this.pausedStepId = null;
    this.isCancelled = false;
    
    this.updateState({
      status: 'running',
      currentSteps: [],
      completed: [],
    });
    
    try {
      await this.runLoop();
      
      if (this.isCancelled) {
        return {
          state: { status: 'idle' },
          spawnedTerminals: this.spawnedTerminals,
          failedSteps: Array.from(this.failed.keys()),
        };
      }
      
      // Check for failures
      if (this.failed.size > 0) {
        const firstEntry = this.failed.entries().next();
        if (!firstEntry.value) {
          throw new Error('Failed set is non-empty but has no entries');
        }
        const [failedStep, message] = firstEntry.value;
        this.updateState({
          status: 'error',
          failedStep,
          message,
          completed: Array.from(this.completed),
        });
        return {
          state: { status: 'error', failedStep, message, completed: Array.from(this.completed) },
          spawnedTerminals: this.spawnedTerminals,
          failedSteps: Array.from(this.failed.keys()),
        };
      }
      
      this.updateState({ status: 'complete', spawnedTerminals: this.spawnedTerminals });
      this.emit('event', { type: 'completed' });
      
      return {
        state: { status: 'complete', spawnedTerminals: this.spawnedTerminals },
        spawnedTerminals: this.spawnedTerminals,
        failedSteps: [],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.updateState({
        status: 'error',
        failedStep: 'unknown',
        message,
        completed: Array.from(this.completed),
      });
      return {
        state: { status: 'error', failedStep: 'unknown', message, completed: Array.from(this.completed) },
        spawnedTerminals: this.spawnedTerminals,
        failedSteps: Array.from(this.failed.keys()),
      };
    }
  }
  
  /**
   * Main execution loop - runs until all steps complete or cancelled
   */
  private async runLoop(): Promise<void> {
    while (this.completed.size < this.steps.length && !this.isCancelled) {
      // Find ready steps (all deps completed, not started, not failed)
      const ready = this.steps.filter(step =>
        !this.completed.has(step.id) &&
        !this.running.has(step.id) &&
        !this.failed.has(step.id) &&
        (step.dependsOn ?? []).every(depId => this.completed.has(depId))
      );
      
      if (ready.length === 0) {
        // No ready steps - either all done, all blocked, or waiting
        if (this.running.size === 0) {
          // Nothing running and nothing ready - we're stuck or done
          break;
        }
        // Wait for running steps to complete
        await new Promise(resolve => setTimeout(resolve, 100));
        continue;
      }
      
      // Update state with currently running steps
      this.updateState({
        status: 'running',
        currentSteps: [...Array.from(this.running), ...ready.map(s => s.id)],
        completed: Array.from(this.completed),
      });
      
      // Execute ready steps in parallel
      await Promise.all(ready.map(step => this.executeStep(step)));
    }
  }
  
  /**
   * Execute a single step
   */
  private async executeStep(step: WorkflowStep): Promise<void> {
    const stepType = getStepType(step.type);
    if (!stepType) {
      this.failed.set(step.id, `Unknown step type: ${step.type}`);
      return;
    }
    
    this.running.add(step.id);
    
    const context: StepExecutionContext = {
      spaceId: this.spaceId,
      step,
      emit: (event) => this.emit('event', event),
      repoPath: this.repoPath,
    };
    
    const result = await stepType.execute(step.config, context);
    
    this.running.delete(step.id);
    
    if (!result.success) {
      this.failed.set(step.id, result.error || 'Unknown error');
      return;
    }
    
    if (result.terminalId) {
      this.spawnedTerminals.push(result.terminalId);
    }
    
    // Handle interactive pause
    if (result.pauseForInteraction) {
      this.isPaused = true;
      this.pausedStepId = step.id;
      
      this.updateState({
        status: 'paused',
        waitingFor: step.id,
        reason: 'interactive',
      });
      
      // Wait for user to continue
      await new Promise<void>(resolve => {
        this.continueResolver = resolve;
      });
      
      this.isPaused = false;
      this.pausedStepId = null;
      this.emit('event', { type: 'resumed' });
    }
    
    this.completed.add(step.id);
  }
  
  /**
   * Continue workflow after interactive pause
   */
  continue(): void {
    if (this.continueResolver) {
      this.continueResolver();
      this.continueResolver = null;
    }
  }
  
  /**
   * Cancel the workflow
   */
  cancel(): void {
    this.isCancelled = true;
    this.emit('event', { type: 'cancelled' });
    
    // Resume if paused so the loop can exit
    if (this.continueResolver) {
      this.continueResolver();
      this.continueResolver = null;
    }
  }
  
  /**
   * Get spawned terminal IDs (for cleanup)
   */
  getSpawnedTerminals(): string[] {
    return [...this.spawnedTerminals];
  }
  
  private updateState(state: WorkflowExecutionState): void {
    this.onStateChange(state);
    this.emit('stateChange', state);
  }
}


