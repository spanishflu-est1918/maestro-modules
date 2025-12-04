/**
 * Kanban Column Component
 *
 * A single column in the Kanban board representing a task status.
 * Features smooth drag-and-drop with visual drop indicators.
 */

import { useState, useCallback, useMemo } from 'react';
import { useDroppable } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import type { UniqueIdentifier } from '@dnd-kit/core';
import { cn } from '@/lib/utils';
import type { Task, TaskStatus } from '../types';
import { SortableKanbanCard } from './SortableKanbanCard';

interface KanbanColumnProps {
  id: TaskStatus;
  title: string;
  tasks: Task[];
  activeId: UniqueIdentifier | null;
  overId: UniqueIdentifier | null;
  onAddTask: (title: string) => void;
  onSelectTask: (taskId: string) => void;
  onArchiveAll?: () => void;
}

export function KanbanColumn({
  id,
  title,
  tasks,
  activeId,
  overId,
  onAddTask,
  onSelectTask,
  onArchiveAll,
}: KanbanColumnProps) {
  const [newTaskTitle, setNewTaskTitle] = useState('');

  const { setNodeRef, isOver } = useDroppable({ id });

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (newTaskTitle.trim()) {
        onAddTask(newTaskTitle.trim());
        setNewTaskTitle('');
      }
    },
    [newTaskTitle, onAddTask]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (newTaskTitle.trim()) {
          onAddTask(newTaskTitle.trim());
          setNewTaskTitle('');
        }
      }
    },
    [newTaskTitle, onAddTask]
  );

  const taskIds = useMemo(() => tasks.map((t) => t.id), [tasks]);

  // Check if any task in this column is being hovered over
  const isOverColumn = isOver || (overId && taskIds.includes(overId as string));

  // Check if we're dragging and currently over this column
  const isDragTarget = activeId && isOverColumn;

  return (
    <div
      ref={setNodeRef}
      data-testid={`kanban-column-${id}`}
      className={cn(
        'kanban-column flex flex-col h-full rounded-xl',
        'bg-muted/20 border border-border/50',
        'transition-all duration-200 ease-out',
        isDragTarget && 'bg-primary/5 border-primary/30 ring-2 ring-primary/20 ring-offset-2 ring-offset-background'
      )}
    >
      {/* Column header */}
      <div className="flex items-center justify-between px-3 py-3 border-b border-border/30">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <span className={cn(
            'text-xs font-medium px-2 py-0.5 rounded-full',
            'bg-muted text-muted-foreground'
          )}>
            {tasks.length}
          </span>
        </div>
      </div>

      {/* Tasks list with sortable context */}
      <div className="flex-1 overflow-y-auto p-2">
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          <div className="space-y-2 min-h-[60px]">
            {tasks.map((task) => (
              <SortableKanbanCard
                key={task.id}
                task={task}
                isOverlay={activeId === task.id}
                onClick={() => onSelectTask(task.id)}
              />
            ))}

            {/* Empty state drop zone */}
            {tasks.length === 0 && (
              <div className={cn(
                'h-20 rounded-lg border-2 border-dashed',
                'flex items-center justify-center',
                'transition-colors duration-200',
                isDragTarget
                  ? 'border-primary/50 bg-primary/5'
                  : 'border-transparent'
              )}>
                {isDragTarget && (
                  <span className="text-xs text-primary/70 font-medium">
                    Drop here
                  </span>
                )}
              </div>
            )}
          </div>
        </SortableContext>
      </div>

      {/* Quick add input */}
      <form onSubmit={handleSubmit} className="p-2 border-t border-border/30">
        <input
          data-testid={`kanban-add-${id}`}
          type="text"
          value={newTaskTitle}
          onChange={(e) => setNewTaskTitle(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="+ Add task..."
          className={cn(
            'w-full bg-transparent rounded-lg px-3 py-2',
            'text-xs text-muted-foreground placeholder:text-muted-foreground/50',
            'hover:bg-muted/30 focus:bg-muted/50',
            'focus:outline-none focus:text-foreground',
            'transition-colors duration-150'
          )}
        />
      </form>

      {/* Archive button for Done column */}
      {onArchiveAll && tasks.length > 0 && (
        <button
          onClick={onArchiveAll}
          className={cn(
            'mx-2 mb-2 p-2 rounded-lg',
            'text-xs text-muted-foreground',
            'hover:text-foreground hover:bg-muted/50',
            'transition-colors duration-150'
          )}
        >
          Archive all
        </button>
      )}
    </div>
  );
}
