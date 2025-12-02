/**
 * Tags Module (v2)
 *
 * Provides tag management for spaces:
 * - SpaceWidget: Tag selector in SpaceCard header (via direct import, not registry)
 * - StatusBar: Tag filter in the top bar
 * - Commands: Quick tag operations
 *
 * Tags are stored in the tags store and assigned to spaces.
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { TagFilter } from './TagFilter';

export default class TagsModule extends MaestroModule {
  async onload() {
    // Register the tag filter as a status bar item (left side)
    this.registerStatusBarItem({
      id: 'tag-filter',
      component: TagFilter,
      position: 'left',
      order: 0,
    });

    // Register command to toggle tag filter
    this.addCommand({
      id: 'toggle-filter',
      name: 'Toggle Tag Filter',
      shortcut: 'Cmd+Shift+T',
      callback: () => this.toggleTagFilter(),
    });

    console.log('[TagsModule] Loaded');
  }

  onunload() {
    console.log('[TagsModule] Unloaded');
  }

  private toggleTagFilter() {
    // Find and click the tag filter button
    const filterButton = document.querySelector('[data-tag-filter-toggle]') as HTMLButtonElement;
    if (filterButton) {
      filterButton.click();
    }
  }
}
