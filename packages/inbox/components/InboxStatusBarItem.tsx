import { useMemo } from 'react';
import { Inbox } from 'lucide-react';
import { useSnapshot } from 'valtio';
import { contributionRegistry } from '@/lib/maestro-sdk';
import { navigationActions } from '@/stores/workspace.store';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { INBOX_SPACE_ID } from '../constants';

/**
 * Status bar item showing inbox count badge.
 * Clicking navigates to the inbox space.
 */
export function InboxStatusBarItem() {
  // Subscribe to registry changes to recompute count when handlers change
  const registryState = useSnapshot(contributionRegistry.state);

  const inboxCount = useMemo(() => {
    // Access registryState.version to ensure reactivity when handlers change
    void registryState.version;

    const handlers = contributionRegistry.getAllTransferHandlers();
    return handlers.reduce((sum, handler) => {
      return sum + handler.getTransferableItems(INBOX_SPACE_ID).length;
    }, 0);
  }, [registryState.version]);

  const handleClick = () => {
    // Navigate to inbox space
    navigationActions.drillIn(INBOX_SPACE_ID);
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          onClick={handleClick}
          data-testid="inbox-status-bar-button"
          className={cn(
            'relative p-1.5 rounded-md transition-colors',
            'text-muted-foreground hover:text-foreground hover:bg-accent',
            inboxCount > 0 && 'text-foreground'
          )}
        >
          <Inbox className="w-4 h-4" />
          {inboxCount > 0 && (
            <span
              data-testid="inbox-count-badge"
              className="absolute -top-1 -right-1 flex items-center justify-center min-w-4 h-4 px-1 text-[10px] font-medium bg-primary text-primary-foreground rounded-full"
            >
              {inboxCount > 99 ? '99+' : inboxCount}
            </span>
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        <p className="text-xs">
          Inbox {inboxCount > 0 && `(${inboxCount})`}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
