/**
 * Sortable Kanban Card Component
 *
 * Wrapper for KanbanCard with smooth drag-and-drop animations.
 * Uses dnd-kit's sortable preset with custom styling.
 */

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { cn } from '@/lib/utils';
import type { Task } from '../types';
import { KanbanCard } from './KanbanCard';

interface SortableKanbanCardProps {
  task: Task;
  isOverlay?: boolean;
  onClick?: () => void;
}

export function SortableKanbanCard({
  task,
  isOverlay: _isOverlay,
  onClick,
}: SortableKanbanCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
  } = useSortable({
    id: task.id,
    transition: {
      duration: 200,
      easing: 'cubic-bezier(0.25, 1, 0.5, 1)',
    },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  // Hide the original card when dragging (overlay shows instead)
  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="opacity-30"
      >
        <KanbanCard task={task} isPlaceholder />
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'touch-none',
        isOver && 'relative before:absolute before:inset-x-0 before:-top-1 before:h-0.5 before:bg-primary before:rounded-full'
      )}
      {...attributes}
      {...listeners}
    >
      <KanbanCard
        task={task}
        onClick={onClick}
        isDragging={false}
      />
    </div>
  );
}
