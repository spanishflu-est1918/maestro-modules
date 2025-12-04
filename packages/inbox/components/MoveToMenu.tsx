import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
  ContextMenuItem,
} from '@/components/ui/context-menu';
import { useSpacesStore } from '@/stores/spaces.store';
import { INBOX_SPACE_ID } from '../constants';

interface MoveToMenuProps {
  /** Current space the item is in (will be excluded from targets) */
  currentSpaceId: string;
  /** Callback when user selects a target space */
  onMove: (targetSpaceId: string) => void;
  /** Optional: Disable menu items that fail this check */
  canMoveTo?: (spaceId: string) => boolean;
}

/**
 * Context menu submenu for moving items between spaces.
 * Shows all non-archived spaces as targets, with inbox first.
 *
 * Usage:
 * ```tsx
 * <ContextMenu>
 *   <ContextMenuTrigger>...</ContextMenuTrigger>
 *   <ContextMenuContent>
 *     <MoveToMenu
 *       currentSpaceId={item.spaceId}
 *       onMove={(toSpaceId) => transferItem(item.id, toSpaceId)}
 *     />
 *   </ContextMenuContent>
 * </ContextMenu>
 * ```
 */
export function MoveToMenu({ currentSpaceId, onMove, canMoveTo }: MoveToMenuProps) {
  const { spaces } = useSpacesStore();

  // Get all non-archived spaces except the current one
  const targetSpaces = useMemo(() => {
    return Object.values(spaces)
      .filter((space) => !space.archived && space.id !== currentSpaceId)
      .sort((a, b) => {
        // Inbox always first
        if (a.id === INBOX_SPACE_ID) return -1;
        if (b.id === INBOX_SPACE_ID) return 1;
        // Then alphabetically
        return a.name.localeCompare(b.name);
      });
  }, [spaces, currentSpaceId]);

  if (targetSpaces.length === 0) {
    return null;
  }

  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger>
        <ArrowRight className="w-4 h-4 mr-2" />
        Move to...
      </ContextMenuSubTrigger>
      <ContextMenuSubContent className="min-w-[160px]">
        {targetSpaces.map((space) => {
          const disabled = canMoveTo ? !canMoveTo(space.id) : false;

          return (
            <ContextMenuItem
              key={space.id}
              onClick={() => !disabled && onMove(space.id)}
              disabled={disabled}
              className="flex items-center gap-2"
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: space.color }}
              />
              <span className="truncate">{space.name}</span>
            </ContextMenuItem>
          );
        })}
      </ContextMenuSubContent>
    </ContextMenuSub>
  );
}
