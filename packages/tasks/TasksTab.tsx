/**
 * Tasks Tab View
 *
 * Full Kanban board for task management with columns for
 * Inbox, Next, Active, and Done statuses.
 *
 * NOTE: This component uses the useKanbanData hook for data access.
 * Child components (TaskColumn, TaskCard) may still import from stores
 * directly as they are internal to this module.
 */

import { useState } from 'react';
import type {
  DragEndEvent,
  DragStartEvent} from '@dnd-kit/core';
import {
  DndContext,
  DragOverlay,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useKanbanData } from './hooks';
import { TaskColumn } from './components/TaskColumn';
import { TaskCard } from './components/TaskCard';
import type { ModuleProps } from '@/lib/module-types';
import type { TaskStatus } from '@/stores/tasks.store';

interface TasksTabProps extends ModuleProps {
  boardTabId?: string;
  showStats?: boolean;
}

const COLUMNS: Array<{ id: TaskStatus; title: string }> = [
  { id: 'inbox', title: 'Inbox' },
  { id: 'next', title: 'Next' },
  { id: 'active', title: 'Active' },
  { id: 'done', title: 'Done ✓' },
];

export function TasksTab({ tabId, showStats = true }: TasksTabProps) {
  const boardTabId = tabId || 'default';
  const [activeId, setActiveId] = useState<string | null>(null);

  // Use module hook for data access
  const { tasks, tasksByColumn, stats, moveTask } = useKanbanData(boardTabId);

  // Configure sensors for better drag experience
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);

    if (!over) return;

    const taskId = active.id as string;
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    // Determine target column from drop zone
    let newStatus: TaskStatus;

    // Check if we dropped on a column directly
    if (over.id === 'inbox' || over.id === 'next' || over.id === 'active' || over.id === 'done') {
      newStatus = over.id as TaskStatus;
    } else {
      // Dropped on another task - find its column
      const overTask = tasks.find((t) => t.id === over.id);
      if (!overTask) return;
      newStatus = overTask.status;
    }

    // Only move if status changed
    if (task.status !== newStatus) {
      moveTask(taskId, newStatus);
    }
  };

  const handleDragCancel = () => {
    setActiveId(null);
  };

  const activeTask = activeId ? tasks.find((t) => t.id === activeId) : null;

  return (
    <div className="tasks-view flex flex-col h-full">
      {/* Header with stats */}
      {showStats && (
        <div className="h-14 flex items-center justify-between px-4 border-b border-border">
          <h2 className="text-lg font-semibold">Tasks</h2>
          <div className="flex gap-4 text-sm text-muted-foreground">
            <span>Active: {stats.active}</span>
            <span>Today: {stats.completedToday}</span>
          </div>
        </div>
      )}

      {/* Board */}
      <div className="flex-1 overflow-hidden">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <div className="task-board grid grid-cols-4 gap-4 p-4 h-full">
            {COLUMNS.map((column) => (
              <TaskColumn
                key={column.id}
                id={column.id}
                title={column.title}
                tasks={tasksByColumn[column.id]}
                boardTabId={boardTabId}
              />
            ))}
          </div>

          <DragOverlay>{activeTask ? <TaskCard task={activeTask} /> : null}</DragOverlay>
        </DndContext>
      </div>
    </div>
  );
}

