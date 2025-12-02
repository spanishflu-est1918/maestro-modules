/**
 * What's Next Module Manifest
 */

import type { ModuleManifest } from '@/lib/module-types';

export const manifest: ModuleManifest = {
  id: 'whats-next',
  name: "What's Next",
  version: '1.0.0',
  icon: 'ArrowRight',

  displayModes: {
    embedded: {
      component: 'WhatsNextEmbedded',
      defaultProps: {},
    },
  },

  // Uses space.next field from spaces store
  storageKey: 'maestro-spaces',

  permissions: ['storage', 'spaces'],
};
