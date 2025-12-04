/**
 * TaskRow Component
 *
 * Individual task row with checkbox, content, and action buttons.
 * Designed for stable layout (no movement on hover).
 */

import { useState, useCallback, useRef, useEffect, memo } from 'react';
import { Check, Trash2, Star, GripVertical, MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TaskWithDepth } from '@/stores/workspace-tasks.store';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { MoveToMenu } from '@/modules/inbox/components/MoveToMenu';

// Constants
const INDENT_PX = 12;

export interface TaskRowProps {
  task: TaskWithDepth;
  isDragging?: boolean;
  dragHandleRef?: (node: HTMLElement | null) => void;
  dragHandleProps?: Record<string, unknown>;
  onToggle: (taskId: string) => void;
  onUpdate: (taskId: string, content: string) => void;
  onArchive: (taskId: string) => void;
  onToggleFavourite: (taskId: string) => void;
  onMoveToSpace?: (taskId: string, targetSpaceId: string) => void;
}

export const TaskRow = memo(function TaskRow({
  task,
  isDragging,
  dragHandleRef,
  dragHandleProps,
  onToggle,
  onUpdate,
  onArchive,
  onToggleFavourite,
  onMoveToSpace,
}: TaskRowProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(task.content);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleToggle = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!isEditing) {
        onToggle(task.id);
      }
    },
    [task.id, isEditing, onToggle]
  );

  const handleStartEdit = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      setEditValue(task.content);
      setIsEditing(true);
    },
    [task.content]
  );

  const handleSave = useCallback(() => {
    const trimmed = editValue.trim();
    if (trimmed && trimmed !== task.content) {
      onUpdate(task.id, trimmed);
    }
    setIsEditing(false);
  }, [editValue, task.id, task.content, onUpdate]);

  const handleCancel = useCallback(() => {
    setEditValue(task.content);
    setIsEditing(false);
  }, [task.content]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        handleSave();
      } else if (e.key === 'Escape') {
        handleCancel();
      }
    },
    [handleSave, handleCancel]
  );

  const handleDelete = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onArchive(task.id);
    },
    [task.id, onArchive]
  );

  const handleToggleFavourite = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onToggleFavourite(task.id);
    },
    [task.id, onToggleFavourite]
  );

  const handleMoveToSpace = useCallback(
    (targetSpaceId: string) => {
      onMoveToSpace?.(task.id, targetSpaceId);
    },
    [task.id, onMoveToSpace]
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          data-testid="task-row"
          data-task-id={task.id}
          data-depth={task.depth}
          className={cn(
            'group/task flex items-center gap-1.5 pr-1 py-1.5 rounded-md',
            'transition-colors duration-100',
            isDragging ? 'opacity-30' : 'hover:bg-muted/40'
          )}
          style={{ paddingLeft: 4 + task.depth * INDENT_PX }}
        >
      {/* Drag handle - always present, opacity changes */}
      <button
        ref={dragHandleRef}
        {...dragHandleProps}
        data-testid="drag-handle"
        type="button"
        className={cn(
          'flex-shrink-0 w-5 h-5 flex items-center justify-center rounded cursor-grab active:cursor-grabbing',
          'text-muted-foreground/30 group-hover/task:text-muted-foreground/70',
          'hover:bg-muted/50 transition-colors duration-100',
          'focus:outline-none focus-visible:ring-1 focus-visible:ring-ring'
        )}
        tabIndex={0}
        aria-label="Drag to reorder. Drag right onto another task to nest."
      >
        <GripVertical className="w-3.5 h-3.5" />
      </button>

      {/* Checkbox */}
      <button
        type="button"
        onClick={handleToggle}
        className={cn(
          'flex-shrink-0 w-4 h-4 rounded border-2 transition-all duration-100',
          'flex items-center justify-center',
          task.completed
            ? 'bg-primary border-primary'
            : 'border-muted-foreground/30 hover:border-primary/50'
        )}
        aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
      >
        {task.completed && <Check className="w-3 h-3 text-primary-foreground" strokeWidth={3} />}
      </button>

      {/* Content */}
      {isEditing ? (
        <input
          ref={inputRef}
          type="text"
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleSave}
          onClick={(e) => e.stopPropagation()}
          className="flex-1 bg-transparent text-xs text-foreground outline-none min-w-0 py-0.5"
        />
      ) : (
        <span
          onClick={handleStartEdit}
          className={cn(
            'flex-1 text-xs leading-relaxed break-words cursor-text py-0.5',
            task.completed ? 'line-through text-muted-foreground' : 'text-foreground'
          )}
        >
          {task.content}
        </span>
      )}

      {/* Actions - always present in DOM, opacity changes on hover */}
      <div className="flex items-center gap-0.5 opacity-0 group-hover/task:opacity-100 transition-opacity duration-100">
        {/* Favourite button - always visible if favourited */}
        <button
          type="button"
          onClick={handleToggleFavourite}
          className={cn(
            'flex-shrink-0 p-1 rounded transition-colors duration-100',
            task.isFavourited
              ? 'text-amber-400 hover:text-amber-500 opacity-100'
              : 'text-muted-foreground hover:text-amber-400 hover:bg-amber-400/10'
          )}
          style={task.isFavourited ? { opacity: 1 } : undefined}
          title={task.isFavourited ? 'Remove from favourites' : 'Add to favourites'}
        >
          <Star className={cn('w-3 h-3', task.isFavourited && 'fill-current')} />
        </button>

        {/* More options dropdown - for move, etc. */}
        {onMoveToSpace && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                data-testid="task-more-options"
                className="flex-shrink-0 p-1 rounded transition-colors duration-100 text-muted-foreground hover:text-foreground hover:bg-muted/50"
                title="More options"
              >
                <MoreHorizontal className="w-3 h-3" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <MoveToMenu currentSpaceId={task.spaceId} onMove={handleMoveToSpace} isDropdown />
              <DropdownMenuItem onClick={handleDelete} className="text-destructive">
                <Trash2 className="w-4 h-4 mr-2" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* Delete button */}
        <button
          type="button"
          onClick={handleDelete}
          className="flex-shrink-0 p-1 rounded transition-colors duration-100 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
          title="Delete task"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        {onMoveToSpace && (
          <MoveToMenu currentSpaceId={task.spaceId} onMove={handleMoveToSpace} />
        )}
        <ContextMenuItem onClick={handleDelete} className="text-destructive">
          <Trash2 className="w-4 h-4 mr-2" />
          Delete
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
});
