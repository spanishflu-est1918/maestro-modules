/**
 * Kanban Column Component
 *
 * A single column in the Kanban board representing a task status.
 */

import { useState, useCallback } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { cn } from '@/lib/utils';
import type { Task, TaskStatus } from '../types';
import { SortableKanbanCard } from './SortableKanbanCard';

interface KanbanColumnProps {
  id: TaskStatus;
  title: string;
  tasks: Task[];
  onAddTask: (title: string) => void;
  onSelectTask: (taskId: string) => void;
  onArchiveAll?: () => void;
}

export function KanbanColumn({
  id,
  title,
  tasks,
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

  const taskIds = tasks.map((t) => t.id);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'kanban-column flex flex-col h-full rounded-lg border border-border bg-muted/30 p-3',
        isOver && 'ring-2 ring-primary ring-offset-2'
      )}
    >
      {/* Column header */}
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        <span className="text-xs text-muted-foreground">{tasks.length}</span>
      </div>

      {/* Tasks list */}
      <div className="flex-1 overflow-y-auto space-y-2">
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <SortableKanbanCard
              key={task.id}
              task={task}
              onClick={() => onSelectTask(task.id)}
            />
          ))}
        </SortableContext>
      </div>

      {/* Quick add */}
      <form onSubmit={handleSubmit} className="mt-2">
        <input
          type="text"
          value={newTaskTitle}
          onChange={(e) => setNewTaskTitle(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="+ Add task..."
          className={cn(
            'w-full bg-transparent border-0 px-2 py-1.5',
            'text-xs text-muted-foreground placeholder:text-muted-foreground/60',
            'focus:outline-none focus:text-foreground',
            'transition-colors'
          )}
        />
      </form>

      {/* Archive button for Done column */}
      {onArchiveAll && tasks.length > 0 && (
        <button
          onClick={onArchiveAll}
          className="mt-2 w-full p-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded transition-colors"
        >
          Archive all
        </button>
      )}
    </div>
  );
}
