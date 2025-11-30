/**
 * Notes Module
 *
 * Provides note-taking with two display modes:
 * - Embedded: Inline rich text editor for SpaceCard
 * - Tab: Full Obsidian-like panel with sidebar and editor
 */

import { moduleRegistry } from '@/lib/module-registry';
import { manifest } from './manifest';
import { NotesEmbedded } from './NotesEmbedded';
import { NotesTab } from './NotesTab';

// Register the module
moduleRegistry.register(manifest, {
  embedded: NotesEmbedded,
  tab: NotesTab,
});

// Export for direct imports if needed
export { manifest } from './manifest';
export { NotesEmbedded } from './NotesEmbedded';
export { NotesTab } from './NotesTab';
export * from './types';

