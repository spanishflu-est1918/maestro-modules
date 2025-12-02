/**
 * Vault Module (v2)
 *
 * Manages archived spaces (vault):
 * - Overlay: Drawer showing archived spaces
 * - StatusBar: Vault button with badge count
 * - Commands: Toggle vault drawer
 *
 * Spaces can be moved to the vault to hide them from the main view.
 * Vaulting closes all browser tabs, terminals, and agents to free resources.
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { VaultOverlay } from './components/VaultOverlay';
import { VaultStatusBarItem } from './components/VaultStatusBarItem';

export default class VaultModule extends MaestroModule {
  async onload() {
    // Register the vault overlay (drawer)
    this.registerOverlay({
      id: 'vault-drawer',
      component: VaultOverlay,
      order: 20,
    });

    // Register vault button in status bar
    this.addStatusBarItem({
      id: 'vault-button',
      component: VaultStatusBarItem,
      position: 'right',
      order: 90,
    });

    // Register toggle command
    this.addCommand({
      id: 'toggle-vault',
      name: 'Toggle Vault',
      shortcut: 'Cmd+Shift+V',
      callback: () => this.toggleVault(),
    });

    console.log('[VaultModule] Loaded');
  }

  onunload() {
    console.log('[VaultModule] Unloaded');
  }

  private toggleVault() {
    // Emit event that VaultOverlay listens to
    window.dispatchEvent(new CustomEvent('vault:toggle'));
  }
}
