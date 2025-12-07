/**
 * Tags Module Manifest
 */

import type { ModuleManifest } from '@/lib/maestro-sdk/types';

export const manifest: ModuleManifest = {
  id: 'tags',
  name: 'Tags',
  version: '1.0.0',
  icon: 'Tag',

  displayModes: {},

  storageKey: 'maestro-tags',

  permissions: ['storage', 'spaces'],
};
