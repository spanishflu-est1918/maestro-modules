/**
 * Browser Tab View
 *
 * Full browser panel that can be opened in floating windows.
 * Wraps BrowserPanel from components with module-aware props.
 */

import { BrowserPanel } from '@/components/Browser/BrowserPanel';
import { useWorkspaceStore } from '@/stores/workspace.store';
import type { BrowserTabProps } from './types';

export function BrowserTab({ tabId }: BrowserTabProps) {
  // Get the tab from workspace store
  const { tabs } = useWorkspaceStore();
  const tab = tabs.find((t) => t.id === tabId);

  if (!tab) {
    return (
      <div className="h-full w-full flex items-center justify-center text-muted-foreground">
        <p>Browser not found</p>
      </div>
    );
  }

  // Browser is always considered active when rendered in a window
  return (
    <div className="h-full w-full flex flex-col">
      <BrowserPanel tab={tab} isActive={true} />
    </div>
  );
}

