/**
 * TaskDragPreview Component
 *
 * Ghost element shown while dragging a task.
 * Shows nesting indicator when dragging right.
 */

import { Check, GripVertical, CornerDownRight, CornerUpLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TaskWithDepth } from '@/stores/workspace-tasks.store';

export interface TaskDragPreviewProps {
  task: TaskWithDepth;
  isNesting: boolean;
  isUnnesting?: boolean;
}

export function TaskDragPreview({ task, isNesting, isUnnesting }: TaskDragPreviewProps) {
  return (
    <div
      className={cn(
        'flex items-center gap-1.5 px-2 py-1.5 rounded-md',
        'bg-background shadow-lg border',
        isNesting ? 'border-primary ring-2 ring-primary/20' : '',
        isUnnesting ? 'border-orange-500 ring-2 ring-orange-500/20' : '',
        !isNesting && !isUnnesting ? 'border-border' : ''
      )}
    >
      <GripVertical className="w-3.5 h-3.5 text-muted-foreground" />
      <div
        className={cn(
          'w-4 h-4 rounded border-2',
          'flex items-center justify-center',
          task.completed ? 'bg-primary border-primary' : 'border-muted-foreground/30'
        )}
      >
        {task.completed && <Check className="w-3 h-3 text-primary-foreground" strokeWidth={3} />}
      </div>
      <span
        className={cn(
          'text-xs leading-relaxed',
          task.completed ? 'line-through text-muted-foreground' : 'text-foreground'
        )}
      >
        {task.content}
      </span>
      {isNesting && (
        <span className="ml-auto text-[10px] text-primary font-medium flex items-center gap-1">
          <CornerDownRight className="w-3 h-3" />
          Nesting
        </span>
      )}
      {isUnnesting && (
        <span className="ml-auto text-[10px] text-orange-500 font-medium flex items-center gap-1">
          <CornerUpLeft className="w-3 h-3" />
          Unnesting
        </span>
      )}
    </div>
  );
}
