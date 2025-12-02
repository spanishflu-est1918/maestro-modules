/**
 * Favourites Module (v2)
 *
 * Provides cross-space starred tasks view:
 * - Overlay: Modal showing all favourited tasks grouped by space
 * - StatusBar: Favourites button with badge count
 * - Commands: Toggle favourites modal
 *
 * Tasks can be starred from any space and viewed in one place.
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { FavouritesOverlay } from './components/FavouritesOverlay';
import { FavouritesStatusBarItem } from './components/FavouritesStatusBarItem';

export default class FavouritesModule extends MaestroModule {
  async onload() {
    // Register the favourites overlay (modal)
    this.registerOverlay({
      id: 'favourites-modal',
      component: FavouritesOverlay,
      order: 10,
    });

    // Register favourites button in status bar
    this.addStatusBarItem({
      id: 'favourites-button',
      component: FavouritesStatusBarItem,
      position: 'right',
      order: 80,
    });

    // Register toggle command
    this.addCommand({
      id: 'toggle-favourites',
      name: 'Toggle Favourites',
      shortcut: 'Cmd+Shift+F',
      callback: () => this.toggleFavourites(),
    });

    console.log('[FavouritesModule] Loaded');
  }

  onunload() {
    console.log('[FavouritesModule] Unloaded');
  }

  private toggleFavourites() {
    // Emit event that FavouritesOverlay listens to
    window.dispatchEvent(new CustomEvent('favourites:toggle'));
  }
}
