/**
 * Browser Module Manifest
 */

import type { ModuleManifest } from '@/lib/module-types';

export const manifest: ModuleManifest = {
  id: 'browser',
  name: 'Browser',
  version: '1.0.0',
  icon: 'Globe',

  displayModes: {
    tab: {
      component: 'BrowserTab',
      defaultProps: {},
    },
  },

  storageKey: 'maestro-browser',

  permissions: ['storage', 'network'],
};

