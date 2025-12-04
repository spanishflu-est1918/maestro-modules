/**
 * Sortable Kanban Card Component
 *
 * Wrapper for KanbanCard with drag-and-drop support.
 */

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Task } from '../types';
import { KanbanCard } from './KanbanCard';

interface SortableKanbanCardProps {
  task: Task;
  onClick?: () => void;
}

export function SortableKanbanCard({ task, onClick }: SortableKanbanCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
    >
      <KanbanCard task={task} onClick={onClick} isDragging={isDragging} />
    </div>
  );
}
