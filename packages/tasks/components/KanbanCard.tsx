/**
 * Kanban Card Component
 *
 * Displays a task in the Kanban board.
 */

import { cn } from '@/lib/utils';
import type { Task } from '../types';
import { PRIORITY_CONFIG } from '../types';

interface KanbanCardProps {
  task: Task;
  onClick?: () => void;
  isDragging?: boolean;
}

export function KanbanCard({ task, onClick, isDragging }: KanbanCardProps) {
  const isActive = task.status === 'in-progress';
  const isDone = task.status === 'done';
  const priorityConfig = PRIORITY_CONFIG[task.priority];

  return (
    <div
      onClick={onClick}
      className={cn(
        'kanban-card p-3 rounded-lg',
        'bg-background/50 border border-border',
        'cursor-pointer hover:border-border/80 hover:bg-background/80',
        'transition-colors',
        isActive && 'border-primary shadow-lg shadow-primary/20',
        isDone && 'opacity-60',
        isDragging && 'opacity-50 shadow-lg'
      )}
    >
      {/* Title with priority */}
      <div className="flex items-start gap-2">
        {/* Priority indicator */}
        {priorityConfig.emoji && (
          <span className="text-sm flex-shrink-0" title={priorityConfig.label}>
            {priorityConfig.emoji}
          </span>
        )}

        {/* Title */}
        <h4
          className={cn(
            'text-sm font-medium text-foreground flex-1',
            isDone && 'line-through text-muted-foreground'
          )}
        >
          {task.title}
        </h4>
      </div>

      {/* Description preview */}
      {task.description && (
        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
          {task.description}
        </p>
      )}

      {/* Labels */}
      {task.labels.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-2">
          {task.labels.map((label) => (
            <span
              key={label}
              className="text-[10px] px-1.5 py-0.5 bg-muted rounded text-muted-foreground"
            >
              {label}
            </span>
          ))}
        </div>
      )}

      {/* Status indicator */}
      {isActive && (
        <div className="flex items-center gap-1 mt-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
          </span>
          <span className="text-[10px] text-primary">In Progress</span>
        </div>
      )}
    </div>
  );
}
