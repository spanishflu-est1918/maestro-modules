/**
 * Step Type Registry
 * 
 * Extensible registry for workflow step types.
 * Add new step types here to support additional automation.
 */

import type {
  StepTypeDefinition,
  StepExecutor,
} from './types';
import type { DockerStepConfig, TerminalStepConfig } from '@/types';
import { appActions } from '@/stores/workspace.store';
import { windowsActions } from '@/stores/windows.store';
import { contributionRegistry } from '@/lib/maestro-sdk/ContributionRegistry';

// =============================================================================
// Docker Step
// =============================================================================

const executeDockerStep: StepExecutor<DockerStepConfig> = async (config, context) => {
  const { emit, step } = context;
  
  emit({ type: 'step-started', stepId: step.id });
  
  try {
    if (config.action === 'ensure-daemon') {
      // Check if Docker daemon is running
      const isRunning = await window.maestro.orchestrator.checkDockerDaemon();
      
      if (!isRunning) {
        // Open Docker Desktop and wait for daemon
        await window.maestro.orchestrator.openApp('Docker');
        
        // Wait for daemon to be ready (up to 30 seconds)
        const ready = await window.maestro.orchestrator.waitForDockerDaemon(30000);
        if (!ready) {
          return { success: false, error: 'Docker daemon did not start within 30 seconds' };
        }
      }
      
      emit({ type: 'step-completed', stepId: step.id });
      return { success: true };
    }
    
    if (config.action === 'start') {
      if (!config.container) {
        return { success: false, error: 'Container name is required for start action' };
      }
      
      // Attempt to start the container
      const startResult = await window.maestro.orchestrator.dockerStart(config.container);
      
      if (!startResult.success) {
        const error = `Failed to start container ${config.container}: ${startResult.error || 'Unknown error'}`;
        emit({ type: 'step-failed', stepId: step.id, error });
        return { success: false, error };
      }
      
      // Wait for container to be healthy/running
      const maxRetries = 15; // 15 seconds
      let isRunning = false;
      let lastStatus = 'unknown';
      
      for (let i = 0; i < maxRetries; i++) {
        // Check container status
        const status = await window.maestro.orchestrator.checkDockerContainerStatus(config.container);
        lastStatus = status;
        console.debug(`[Orchestrator] Docker container ${config.container} status: ${status}`);
        
        if (status === 'running') {
          isRunning = true;
          break;
        }
        
        if (status === 'exited' || status === 'dead') {
          const error = `Container ${config.container} exited unexpectedly`;
          emit({ type: 'step-failed', stepId: step.id, error });
          return { success: false, error };
        }
        
        // Wait 1 second
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
      
      if (!isRunning) {
        const error = `Container ${config.container} failed to start within 15 seconds (status: ${lastStatus})`;
        emit({ type: 'step-failed', stepId: step.id, error });
        return { success: false, error };
      }
      
      emit({ type: 'step-completed', stepId: step.id });
      return { success: true };
    }
    
    if (config.action === 'run') {
      if (!config.container) {
        return { success: false, error: 'Container name is required for run action' };
      }
      if (!config.image) {
        return { success: false, error: 'Image is required for run action' };
      }

      // Attempt to run the container
      const runResult = await window.maestro.orchestrator.dockerRun(config.container, {
        image: config.image,
        ports: config.ports,
        env: config.env,
        volumes: config.volumes,
        remove: config.remove,
      });

      if (!runResult.success) {
        const error = `Failed to run container ${config.container}: ${runResult.error || 'Unknown error'}`;
        emit({ type: 'step-failed', stepId: step.id, error });
        return { success: false, error };
      }

      // After running, the container should be in a 'running' state if successful.
      // We'll use the same polling mechanism to ensure it's truly up and healthy.
      const maxRetries = 15; // 15 seconds
      let isRunning = false;
      let lastStatus = 'unknown';

      for (let i = 0; i < maxRetries; i++) {
        const status = await window.maestro.orchestrator.checkDockerContainerStatus(config.container);
        lastStatus = status;
        console.debug(`[Orchestrator] Docker container ${config.container} status (after run): ${status}`);

        if (status === 'running') {
          isRunning = true;
          break;
        }

        if (status === 'exited' || status === 'dead') {
          const error = `Container ${config.container} exited unexpectedly after run`;
          emit({ type: 'step-failed', stepId: step.id, error });
          return { success: false, error };
        }

        await new Promise(resolve => setTimeout(resolve, 1000));
      }

      if (!isRunning) {
        const error = `Container ${config.container} failed to become running within 15 seconds after run (status: ${lastStatus})`;
        emit({ type: 'step-failed', stepId: step.id, error });
        return { success: false, error };
      }

      emit({ type: 'step-completed', stepId: step.id });
      return { success: true };
    }
    
    if (config.action === 'stop') {
      if (!config.container) {
        return { success: false, error: 'Container name is required for stop action' };
      }
      
      await window.maestro.orchestrator.dockerStop(config.container);
      emit({ type: 'step-completed', stepId: step.id });
      return { success: true };
    }

    return { success: false, error: 'Invalid Docker action' };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    emit({ type: 'step-failed', stepId: step.id, error: message });
    return { success: false, error: message };
  }
};

const validateDockerConfig = (config: DockerStepConfig): { valid: boolean; error?: string } => {
  if (!config.action) {
    return { valid: false, error: 'Action is required' };
  }
  
  if (!config.container) {
    return { valid: false, error: 'Container name is required' };
  }

  if (config.action === 'run' && !config.image) {
    return { valid: false, error: 'Image is required for run action' };
  }
  
  return { valid: true };
};

// =============================================================================
// Terminal Step
// =============================================================================

const executeTerminalStep: StepExecutor<TerminalStepConfig> = async (config, context) => {
  const { emit, step, spaceId, repoPath } = context;
  
  emit({ type: 'step-started', stepId: step.id });
  
  try {
    // Check if Terminal module is available (tab ID is namespaced as moduleId:tabId)
    const terminalTabType = contributionRegistry.getTab('terminal:terminal');
    if (!terminalTabType) {
      // Log available tabs for debugging
      const availableTabs = contributionRegistry.getAllTabs().map(t => t.id);
      console.error('[Orchestrator] Terminal tab not found. Available tabs:', availableTabs);
      return { 
        success: false, 
        error: 'Terminal module not found. Please ensure the Terminal module is loaded.' 
      };
    }
    
    const command = config.command?.trim();
    if (!command) {
      return { success: false, error: 'Command is required' };
    }
    
    // Resolve cwd (handle ~ expansion)
    let cwd: string | undefined = config.cwd?.trim() || undefined;
    try {
      if (cwd && cwd.startsWith('~')) {
        cwd = await window.maestro.orchestrator.expandPath(cwd);
      } else if (!cwd && repoPath) {
        cwd = repoPath;
      }
    } catch (cwdError) {
      console.warn('[Orchestrator] Failed to expand cwd, using default:', cwdError);
      cwd = repoPath;
    }
    
    // Create terminal tab with initial command
    console.debug('[Orchestrator] Creating terminal:', { command, cwd, name: config.name || step.name });
    const tab = appActions.openTab(spaceId, 'terminal', config.name || step.name, {
      terminalState: {
        buffer: '',
        workingDir: cwd || null,
        scrollPosition: 0,
        theme: 'termius-dark' as const,
        initialCommand: command,
      },
    });
    
    if (!tab || !tab.id) {
      return { success: false, error: 'Failed to create terminal tab' };
    }
    
    // Open the terminal in a floating window so user can see it
    windowsActions.openWindow(tab.id, 'floating');
    
    emit({ type: 'step-completed', stepId: step.id, terminalId: tab.id });
    return { success: true, terminalId: tab.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[Orchestrator] Terminal step failed:', message, error);
    emit({ type: 'step-failed', stepId: step.id, error: message });
    return { success: false, error: message };
  }
};

// =============================================================================
// Interactive Terminal Step
// =============================================================================

const executeInteractiveTerminalStep: StepExecutor<TerminalStepConfig> = async (config, context) => {
  const { emit, step, spaceId, repoPath } = context;
  
  emit({ type: 'step-started', stepId: step.id });
  
  try {
    // Check if Terminal module is available (tab ID is namespaced as moduleId:tabId)
    const terminalTabType = contributionRegistry.getTab('terminal:terminal');
    if (!terminalTabType) {
      // Log available tabs for debugging
      const availableTabs = contributionRegistry.getAllTabs().map(t => t.id);
      console.error('[Orchestrator] Terminal tab not found. Available tabs:', availableTabs);
      return { 
        success: false, 
        error: 'Terminal module not found. Please ensure the Terminal module is loaded.' 
      };
    }
    
    const command = config.command?.trim();
    if (!command) {
      return { success: false, error: 'Command is required' };
    }
    
    // Resolve cwd
    let cwd: string | undefined = config.cwd?.trim() || undefined;
    try {
      if (cwd && cwd.startsWith('~')) {
        cwd = await window.maestro.orchestrator.expandPath(cwd);
      } else if (!cwd && repoPath) {
        cwd = repoPath;
      }
    } catch (cwdError) {
      console.warn('[Orchestrator] Failed to expand cwd, using default:', cwdError);
      cwd = repoPath;
    }
    
    // Create terminal tab with initial command
    console.debug(`[StepRegistry] Executing step ${step.id}: ${step.name}`);
    console.debug('[Orchestrator] Creating terminal for interactive step:', { command, cwd, name: config.name || step.name });
    const tab = appActions.openTab(spaceId, 'terminal', config.name || step.name, {
      terminalState: {
        buffer: '',
        workingDir: cwd || null,
        scrollPosition: 0,
        theme: 'termius-dark' as const,
        initialCommand: command,
      },
    });
    
    if (!tab || !tab.id) {
      return { success: false, error: 'Failed to create terminal tab' };
    }
    
    // Open the terminal in a floating window so user can interact
    windowsActions.openWindow(tab.id, 'floating');
    
    // Signal that we need user interaction
    emit({ type: 'paused', stepId: step.id, reason: 'interactive' });
    
    return { 
      success: true, 
      terminalId: tab.id,
      pauseForInteraction: true,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[Orchestrator] Interactive terminal step failed:', message, error);
    emit({ type: 'step-failed', stepId: step.id, error: message });
    return { success: false, error: message };
  }
};

const validateTerminalConfig = (config: TerminalStepConfig): { valid: boolean; error?: string } => {
  if (!config.command || config.command.trim() === '') {
    return { valid: false, error: 'Command is required' };
  }
  return { valid: true };
};

// =============================================================================
// Registry
// =============================================================================

export const stepRegistry: Record<string, StepTypeDefinition> = {
  docker: {
    type: 'docker',
    name: 'Docker Container',
    icon: 'Container',
    execute: executeDockerStep as StepExecutor,
    validate: validateDockerConfig as (config: unknown) => { valid: boolean; error?: string },
  },
  terminal: {
    type: 'terminal',
    name: 'Terminal Command',
    icon: 'Terminal',
    execute: executeTerminalStep as StepExecutor,
    validate: validateTerminalConfig as (config: unknown) => { valid: boolean; error?: string },
  },
  'terminal-interactive': {
    type: 'terminal-interactive',
    name: 'Interactive Command',
    icon: 'KeyRound',
    execute: executeInteractiveTerminalStep as StepExecutor,
    validate: validateTerminalConfig as (config: unknown) => { valid: boolean; error?: string },
  },
};

/**
 * Get a step type definition
 */
export function getStepType(type: string): StepTypeDefinition | undefined {
  return stepRegistry[type];
}

/**
 * Get all registered step types
 */
export function getAllStepTypes(): StepTypeDefinition[] {
  return Object.values(stepRegistry);
}

/**
 * Register a new step type (for extensibility)
 */
export function registerStepType(definition: StepTypeDefinition): void {
  stepRegistry[definition.type] = definition;
}

