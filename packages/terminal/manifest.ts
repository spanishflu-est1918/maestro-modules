/**
 * Terminal Module Manifest
 */

import type { ModuleManifest } from '@/lib/module-types';

export const manifest: ModuleManifest = {
  id: 'terminal',
  name: 'Terminal',
  version: '1.0.0',
  icon: 'Terminal',

  displayModes: {
    tab: {
      component: 'TerminalTab',
      defaultProps: {},
    },
  },

  storageKey: 'maestro-terminal',

  permissions: ['storage', 'system'],
};

