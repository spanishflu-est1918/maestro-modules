/**
 * SortableTaskRow Component
 *
 * Wraps TaskRow with dnd-kit sortable functionality.
 * Handles drop indicators and nest target visualization.
 */

import { memo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CornerDownRight } from 'lucide-react';
import type { TaskWithDepth } from '@/stores/workspace-tasks.store';
import { TaskRow } from './TaskRow';

// Constants
const INDENT_PX = 12;

export interface SortableTaskRowProps {
  task: TaskWithDepth;
  isNestTarget: boolean;
  isDragging: boolean;
  onToggle: (taskId: string) => void;
  onUpdate: (taskId: string, content: string) => void;
  onArchive: (taskId: string) => void;
  onToggleFavourite: (taskId: string) => void;
  onMoveToSpace?: (taskId: string, targetSpaceId: string) => void;
}

export const SortableTaskRow = memo(function SortableTaskRow({
  task,
  isNestTarget,
  isDragging,
  onToggle,
  onUpdate,
  onArchive,
  onToggleFavourite,
  onMoveToSpace,
}: SortableTaskRowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isOver } =
    useSortable({
      id: task.id,
    });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} className="relative">
      {/* Drop indicator line */}
      {isOver && !isNestTarget && (
        <div
          className="absolute left-0 right-2 h-0.5 bg-primary rounded-full -top-px z-10"
          style={{ marginLeft: task.depth * INDENT_PX }}
        />
      )}

      {/* Nest target indicator */}
      {isNestTarget && (
        <div
          className="absolute inset-0 rounded-md border-2 border-dashed border-primary bg-primary/5 z-10 pointer-events-none"
          style={{ marginLeft: task.depth * INDENT_PX }}
        >
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 px-2 py-0.5 bg-primary text-primary-foreground text-[10px] font-medium rounded">
            <CornerDownRight className="w-3 h-3" />
            Make subtask
          </div>
        </div>
      )}

      <TaskRow
        task={task}
        isDragging={isDragging}
        dragHandleRef={setActivatorNodeRef}
        dragHandleProps={listeners}
        onToggle={onToggle}
        onUpdate={onUpdate}
        onArchive={onArchive}
        onToggleFavourite={onToggleFavourite}
        onMoveToSpace={onMoveToSpace}
      />
    </div>
  );
});
