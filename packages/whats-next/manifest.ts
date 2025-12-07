/**
 * What's Next Module Manifest
 */

import type { ModuleManifest } from '@/lib/maestro-sdk/types';

export const manifest: ModuleManifest = {
  id: 'whats-next',
  name: "What's Next",
  version: '1.0.0',
  icon: 'ListTodo',

  displayModes: {
    embedded: {
      component: 'WhatsNextEmbedded',
      defaultProps: {},
    },
  },

  storageKey: 'maestro-whats-next',

  permissions: ['storage', 'spaces'],
};
