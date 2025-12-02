/**
 * Tags Module Manifest
 */

import type { ModuleManifest } from '@/lib/module-types';

export const manifest: ModuleManifest = {
  id: 'tags',
  name: 'Tags',
  version: '1.0.0',
  icon: 'Tag',

  displayModes: {
    embedded: {
      component: 'TagSelector',
      defaultProps: {},
    },
  },

  storageKey: 'maestro-tags',

  permissions: ['storage', 'spaces'],
};
