/**
 * Orchestrator Module
 * 
 * Automates project startup workflows with Docker, terminals, and more.
 */

// Module class (main entry point)
export { default as OrchestratorModule } from './OrchestratorModule';

// Components
export { OrchestratorWidget } from './OrchestratorWidget';
export { WorkflowDrawer } from './WorkflowDrawer';
export { WorkflowLaunchButton } from './WorkflowLaunchButton';

// Hooks
export { useWorkflow, useWorkflowExecution } from './hooks';

// Executor
export { WorkflowExecutor } from './executor';

// Step registry
export { stepRegistry, getStepType, getAllStepTypes, registerStepType } from './step-registry';

// Types
export * from './types';

// Manifest
export { manifest } from './manifest';

