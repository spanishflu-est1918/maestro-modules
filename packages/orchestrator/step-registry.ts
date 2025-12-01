/**
 * Step Type Registry
 * 
 * Extensible registry for workflow step types.
 * Add new step types here to support additional automation.
 */

import type { 
  StepTypeDefinition, 
  StepExecutor,
  StepExecutionContext,
} from './types';
import type { DockerStepConfig, TerminalStepConfig } from '@/types';
import { workspaceActions } from '@/stores/workspace.store';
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
      
      await window.maestro.orchestrator.dockerStart(config.container);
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
    
    return { success: false, error: `Unknown docker action: ${config.action}` };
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
  
  if ((config.action === 'start' || config.action === 'stop') && !config.container) {
    return { valid: false, error: `Container name is required for ${config.action} action` };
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
    console.log('[Orchestrator] Creating terminal:', { command, cwd, name: config.name || step.name });
    const tab = workspaceActions.openTab(spaceId, 'terminal', config.name || step.name, {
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
    console.log('[Orchestrator] Creating terminal for interactive step:', { command, cwd, name: config.name || step.name });
    const tab = workspaceActions.openTab(spaceId, 'terminal', config.name || step.name, {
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

