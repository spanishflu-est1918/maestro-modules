/**
 * Tasks Tab View (Unified)
 *
 * Full Kanban board for task management with columns:
 * Inbox → Todo → In Progress → Done
 *
 * Features:
 * - Drag between columns (changes status)
 * - Drag within column (changes position)
 * - Click task → detail panel slides in
 * - Inline create per column
 * - Archive all completed
 */

import { useState } from 'react';
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core';
import {
  DndContext,
  DragOverlay,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useKanbanTasks } from './hooks';
import { KanbanColumn } from './components/KanbanColumn';
import { KanbanCard } from './components/KanbanCard';
import { TaskDetailPanel } from './components/TaskDetailPanel';
import { TASK_COLUMNS, type TaskStatus } from './types';
import type { ModuleProps } from '@/lib/module-types';

interface TasksTabProps extends ModuleProps {
  showStats?: boolean;
}

export function TasksTab({ spaceId, showStats = true }: TasksTabProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const {
    tasks,
    tasksByColumn,
    counts,
    addTask,
    moveToStatus,
    archiveCompleted,
  } = useKanbanTasks(spaceId);

  // Columns to display (exclude archived)
  const visibleColumns = TASK_COLUMNS.filter((c) => c.showInBoard);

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
    const columnIds = visibleColumns.map((c) => c.id);
    if (columnIds.includes(over.id as TaskStatus)) {
      newStatus = over.id as TaskStatus;
    } else {
      // Dropped on another task - find its column
      const overTask = tasks.find((t) => t.id === over.id);
      if (!overTask) return;
      newStatus = overTask.status;
    }

    // Only move if status changed
    if (task.status !== newStatus) {
      moveToStatus(taskId, newStatus);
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
            <span>Active: {counts.active}</span>
            <span>Done: {counts.completed}</span>
          </div>
        </div>
      )}

      {/* Board */}
      <div className="flex-1 overflow-hidden flex">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <div className="task-board grid grid-cols-4 gap-4 p-4 flex-1">
            {visibleColumns.map((column) => (
              <KanbanColumn
                key={column.id}
                id={column.id}
                title={column.title}
                tasks={tasksByColumn[column.id] || []}
                onAddTask={(title) => addTask(title, column.id)}
                onSelectTask={setSelectedTaskId}
                onArchiveAll={column.id === 'done' ? archiveCompleted : undefined}
              />
            ))}
          </div>

          <DragOverlay>
            {activeTask ? <KanbanCard task={activeTask} isDragging /> : null}
          </DragOverlay>
        </DndContext>

        {/* Detail panel */}
        {selectedTaskId && (
          <TaskDetailPanel
            taskId={selectedTaskId}
            onClose={() => setSelectedTaskId(null)}
          />
        )}
      </div>
    </div>
  );
}
