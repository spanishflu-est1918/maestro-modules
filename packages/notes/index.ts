/**
 * Notes Module
 *
 * v2: Uses MaestroModule class (see NotesModule.ts)
 * This file just exports components for direct imports.
 */

// v2 module class (main entry point)
export { default as NotesModule } from './NotesModule';

// Components (for direct imports if needed)
export { NotesEmbedded } from './NotesEmbedded';
export { NotesTab } from './NotesTab';
export { manifest } from './manifest';
export * from './types';

