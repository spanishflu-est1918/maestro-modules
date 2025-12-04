import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
  ContextMenuItem,
} from '@/components/ui/context-menu';
import {
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { useSpacesStore } from '@/stores/spaces.store';
import { INBOX_SPACE_ID } from '../constants';

interface MoveToMenuProps {
  /** Current space the item is in (will be excluded from targets) */
  currentSpaceId: string;
  /** Callback when user selects a target space */
  onMove: (targetSpaceId: string) => void;
  /** Optional: Disable menu items that fail this check */
  canMoveTo?: (spaceId: string) => boolean;
  /** Use DropdownMenu components instead of ContextMenu */
  isDropdown?: boolean;
}

/**
 * Context/dropdown menu submenu for moving items between spaces.
 * Shows all non-archived spaces as targets, with inbox first.
 *
 * Usage with ContextMenu:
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
 *
 * Usage with DropdownMenu:
 * ```tsx
 * <DropdownMenu>
 *   <DropdownMenuTrigger>...</DropdownMenuTrigger>
 *   <DropdownMenuContent>
 *     <MoveToMenu
 *       currentSpaceId={item.spaceId}
 *       onMove={(toSpaceId) => transferItem(item.id, toSpaceId)}
 *       isDropdown
 *     />
 *   </DropdownMenuContent>
 * </DropdownMenu>
 * ```
 */
export function MoveToMenu({ currentSpaceId, onMove, canMoveTo, isDropdown }: MoveToMenuProps) {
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

  // Choose components based on menu type
  const Sub = isDropdown ? DropdownMenuSub : ContextMenuSub;
  const SubTrigger = isDropdown ? DropdownMenuSubTrigger : ContextMenuSubTrigger;
  const SubContent = isDropdown ? DropdownMenuSubContent : ContextMenuSubContent;
  const Item = isDropdown ? DropdownMenuItem : ContextMenuItem;

  return (
    <Sub>
      <SubTrigger data-testid="move-to-trigger">
        <ArrowRight className="w-4 h-4 mr-2" />
        Move to...
      </SubTrigger>
      <SubContent className="min-w-[160px]">
        {targetSpaces.map((space) => {
          const disabled = canMoveTo ? !canMoveTo(space.id) : false;

          return (
            <Item
              key={space.id}
              onClick={() => !disabled && onMove(space.id)}
              disabled={disabled}
              className="flex items-center gap-2"
              data-testid={`move-to-${space.name.toLowerCase().replace(/\s+/g, '-')}`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: space.color }}
              />
              <span className="truncate">{space.name}</span>
            </Item>
          );
        })}
      </SubContent>
    </Sub>
  );
}
