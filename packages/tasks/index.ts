/**
 * Tasks Module
 *
 * v2: Uses MaestroModule class (see TasksModule.ts)
 * This file just exports components for direct imports.
 */

// v2 module class (main entry point)
export { default as TasksModule } from './TasksModule';

// Components (for direct imports if needed)
export { TasksEmbedded } from './TasksEmbedded';
export { TasksTab } from './TasksTab';
export { manifest } from './manifest';
export * from './types';

