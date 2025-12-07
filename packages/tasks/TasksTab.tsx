/**
 * Tasks Tab View (Unified)
 *
 * Full Kanban board for task management with columns:
 * Inbox → Todo → In Progress → Done
 *
 * Features:
 * - Drag between columns (changes status)
 * - Drag within column (reorders with smooth snapping)
 * - Click task → detail panel slides in
 * - Inline create per column
 * - Archive all completed
 */

import { useState, useCallback, useMemo } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCorners,
  pointerWithin,
  rectIntersection,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  MeasuringStrategy,
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
  type CollisionDetection,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import {
  arrayMove,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { useKanbanTasks } from './hooks';
import { KanbanColumn } from './components/KanbanColumn';
import { KanbanCard } from './components/KanbanCard';
import { TaskDetailPanel } from './components/TaskDetailPanel';
import { tasksActions } from './store';
import { TASK_COLUMNS, type TaskStatus } from './types';
import type { ModuleProps } from '@/lib/maestro-sdk/types';

interface TasksTabProps extends ModuleProps {
  showStats?: boolean;
}

export function TasksTab({ spaceId, showStats = true }: TasksTabProps) {
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [overId, setOverId] = useState<UniqueIdentifier | null>(null);

  const {
    tasks,
    tasksByColumn,
    counts,
    addTask,
    archiveCompleted,
  } = useKanbanTasks(spaceId);

  // Columns to display (exclude archived)
  const visibleColumns = useMemo(() => TASK_COLUMNS.filter((c) => c.showInBoard), []);
  const columnIds = useMemo(() => visibleColumns.map((c) => c.id), [visibleColumns]);

  // Create a map of task IDs to their column
  const taskToColumn = useMemo(() => {
    const map = new Map<string, TaskStatus>();
    for (const [status, columnTasks] of Object.entries(tasksByColumn)) {
      for (const task of columnTasks) {
        map.set(task.id, status as TaskStatus);
      }
    }
    return map;
  }, [tasksByColumn]);

  // Configure sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Custom collision detection that works well for Kanban
  const collisionDetection: CollisionDetection = useCallback(
    (args) => {
      // First check if we're over a column
      const pointerCollisions = pointerWithin(args);
      const columnCollision = pointerCollisions.find((c) =>
        columnIds.includes(c.id as TaskStatus)
      );

      if (columnCollision) {
        // We're over a column - check for task collisions within it
        const tasksInColumn = tasksByColumn[columnCollision.id as TaskStatus] || [];
        const taskCollisions = rectIntersection({
          ...args,
          droppableContainers: args.droppableContainers.filter((container) =>
            tasksInColumn.some((t) => t.id === container.id)
          ),
        });

        if (taskCollisions.length > 0) {
          return taskCollisions;
        }

        // Return the column as the collision target
        return [columnCollision];
      }

      // Fall back to closest corners for edge cases
      return closestCorners(args);
    },
    [columnIds, tasksByColumn]
  );

  const findColumn = useCallback((id: UniqueIdentifier): TaskStatus | null => {
    // Check if it's a column ID
    if (columnIds.includes(id as TaskStatus)) {
      return id as TaskStatus;
    }
    // Otherwise find the task's column
    return taskToColumn.get(id as string) || null;
  }, [columnIds, taskToColumn]);

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(event.active.id);
    setOverId(null);
  }, []);

  const handleDragOver = useCallback((event: DragOverEvent) => {
    const { over } = event;
    setOverId(over?.id ?? null);
  }, []);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;

      setActiveId(null);
      setOverId(null);

      if (!over) return;

      const activeId = active.id as string;
      const overId = over.id as string;

      const activeColumn = findColumn(activeId);
      const overColumn = findColumn(overId);

      if (!activeColumn || !overColumn) return;

      // If moving to same column
      if (activeColumn === overColumn) {
        const columnTasks = tasksByColumn[activeColumn];
        const activeIndex = columnTasks.findIndex((t) => t.id === activeId);
        const overIndex = columnIds.includes(overId as TaskStatus)
          ? columnTasks.length // Dropped on column itself = end of column
          : columnTasks.findIndex((t) => t.id === overId);

        if (activeIndex !== overIndex && overIndex !== -1) {
          const newOrder = arrayMove(
            columnTasks.map((t) => t.id),
            activeIndex,
            overIndex
          );
          tasksActions.reorderInColumn(spaceId, activeColumn, newOrder);
        }
      } else {
        // Moving to different column
        const overColumnTasks = tasksByColumn[overColumn];
        const overIndex = columnIds.includes(overId as TaskStatus)
          ? overColumnTasks.length // End of column
          : overColumnTasks.findIndex((t) => t.id === overId);

        tasksActions.moveToPosition(
          activeId,
          overColumn,
          overIndex === -1 ? overColumnTasks.length : overIndex
        );
      }
    },
    [tasksByColumn, columnIds, spaceId, findColumn]
  );

  const handleDragCancel = useCallback(() => {
    setActiveId(null);
    setOverId(null);
  }, []);

  const activeTask = activeId
    ? tasks.find((t) => t.id === activeId)
    : null;

  return (
    <div data-testid="tasks-kanban-view" className="tasks-view flex flex-col h-full">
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
          collisionDetection={collisionDetection}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
          measuring={{
            droppable: {
              strategy: MeasuringStrategy.Always,
            },
          }}
        >
          <div className="task-board grid grid-cols-4 gap-4 p-4 flex-1">
            {visibleColumns.map((column) => (
              <KanbanColumn
                key={column.id}
                id={column.id}
                title={column.title}
                tasks={tasksByColumn[column.id] || []}
                activeId={activeId}
                overId={overId}
                onAddTask={(title) => addTask(title, column.id)}
                onSelectTask={setSelectedTaskId}
                onArchiveAll={column.id === 'done' ? archiveCompleted : undefined}
              />
            ))}
          </div>

          <DragOverlay dropAnimation={{
            duration: 200,
            easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)',
          }}>
            {activeTask ? (
              <KanbanCard task={activeTask} isDragging />
            ) : null}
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
