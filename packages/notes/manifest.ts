/**
 * Notes Module Manifest
 */

import type { ModuleManifest } from '@/lib/maestro-sdk/types';

export const manifest: ModuleManifest = {
  id: 'notes',
  name: 'Notes',
  version: '1.0.0',
  icon: 'FileText',

  displayModes: {
    embedded: {
      component: 'NotesEmbedded',
      defaultProps: {},
    },
    tab: {
      component: 'NotesTab',
      defaultProps: { viewMode: 'panel' },
    },
  },

  storageKey: 'maestro-notes',

  permissions: ['storage', 'spaces'],
};

