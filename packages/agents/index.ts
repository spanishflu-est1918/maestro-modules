/**
 * Agents Module
 *
 * AI agent integration for Maestro.
 * This module spans main process, preload, and renderer.
 */

// Renderer exports
export { default as AgentsModule } from './AgentsModule';
export * from './constants';
export * from './store';
export * from './hooks';
export * from './components';
export * from './widgets';
export * from './agent-icons';

// Service (for other modules to consume)
export { type AgentService } from './service';

// Re-export shared types for renderer usage
export type {
  AgentType,
  AgentSession,
  AgentSessionStatus,
  AgentSource,
  AgentLaunchMode,
  AgentEndReason,
  AgentActivity,
} from './shared/types';
