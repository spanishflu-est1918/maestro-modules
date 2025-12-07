import type { ModuleInfo } from '@/lib/module-registry';

const manifest: ModuleInfo = {
  id: 'notifications',
  name: 'Notifications',
  description: 'Push notifications for mobile and desktop alerts',
  icon: 'Bell',
  category: 'tools',
  canDisable: true,
};

export default manifest;
