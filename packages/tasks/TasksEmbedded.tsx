/**
 * Tasks Embedded View - Redesigned
 *
 * A clean, minimal task list with:
 * - Stable layout (no movement on hover)
 * - Clear drop zones for reordering and nesting
 * - Keyboard-accessible drag handles
 * - Smooth but subtle animations
 */

import { useState, useCallback, useRef, useMemo } from 'react';
import type { DragEndEvent, DragStartEvent, UniqueIdentifier, DragMoveEvent } from '@dnd-kit/core';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
  MeasuringStrategy,
  pointerWithin,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useTasksData } from './hooks';
import { SortableTaskRow } from './components/SortableTaskRow';
import { TaskDragPreview } from './components/TaskDragPreview';
import type { TaskWithDepth } from '@/stores/workspace-tasks.store';
import type { ModuleProps } from '@/lib/module-types';

// Constants
const MAX_DEPTH = 3;
const NEST_THRESHOLD_PX = 40;
const UNNEST_THRESHOLD_PX = -20;

interface TasksEmbeddedProps extends ModuleProps {
  compact?: boolean;
}

export function TasksEmbedded({ spaceId }: TasksEmbeddedProps) {
  const [newTaskContent, setNewTaskContent] = useState('');
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null);
  const [nestingTarget, setNestingTarget] = useState<string | null>(null);
  // Use ref for isUnnesting to avoid stale closure issues in callbacks
  // Also keep a state for visual overlay rendering
  const isUnnestingRef = useRef(false);
  const [isUnnestingVisual, setIsUnnestingVisual] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const {
    tasksWithDepth,
    taskIds,
    addTask,
    toggleTask,
    updateTaskContent,
    archiveTask,
    toggleFavourite,
    moveTask,
    moveToSpace,
  } = useTasksData(spaceId);

  // Find active task for drag overlay
  const activeTask = activeId ? tasksWithDepth.find((t) => t.id === activeId) : null;

  // Build a map for quick task lookups
  const taskMap = useMemo(() => {
    const map = new Map<string, TaskWithDepth>();
    tasksWithDepth.forEach((t) => map.set(t.id, t));
    return map;
  }, [tasksWithDepth]);

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(event.active.id);
    setNestingTarget(null);
    isUnnestingRef.current = false;
    setIsUnnestingVisual(false);
  }, []);

  // Use drag move to detect horizontal offset for nesting/unnesting
  const handleDragMove = useCallback(
    (event: DragMoveEvent) => {
      const { active, delta, over } = event;

      
      const activeTask = taskMap.get(String(active.id));
      if (!activeTask) {
        setNestingTarget(null);
        isUnnestingRef.current = false;
        return;
      }

      // Check if dragging to the left (outdent/unnest)
      if (delta.x < UNNEST_THRESHOLD_PX && activeTask.parentId) {
        setNestingTarget(null);
        isUnnestingRef.current = true;
        setIsUnnestingVisual(true);
        return;
      }

      // Reset unnesting if not dragging far enough left
      isUnnestingRef.current = false;
      setIsUnnestingVisual(false);

      if (!over || over.id === active.id) {
        setNestingTarget(null);
        return;
      }

      const overTask = taskMap.get(String(over.id));

      if (!overTask) {
        setNestingTarget(null);
        return;
      }

      // Check if dragging to the right (indent/nest)
      const isNesting = delta.x > NEST_THRESHOLD_PX;

      if (isNesting) {
        // Validate nesting is allowed
        if (overTask.depth >= MAX_DEPTH - 1) {
          setNestingTarget(null);
          return;
        }

        // Can't nest into own descendants
        const isDescendantOfActive = (checkId: string): boolean => {
          const task = taskMap.get(checkId);
          if (!task?.parentId) return false;
          if (task.parentId === active.id) return true;
          return isDescendantOfActive(task.parentId);
        };

        if (isDescendantOfActive(String(over.id))) {
          setNestingTarget(null);
          return;
        }

        // Can't nest if already a child of this task
        if (activeTask.parentId === over.id) {
          setNestingTarget(null);
          return;
        }

        setNestingTarget(String(over.id));
      } else {
        setNestingTarget(null);
      }
    },
    [taskMap]
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over, delta } = event;

      const activeTask = taskMap.get(String(active.id));

      // Calculate actual drag distance from rect positions
      let actualDeltaX = delta.x;
      const activeRect = active.rect.current.translated;
      if (activeRect && active.rect.current.initial) {
        actualDeltaX = activeRect.left - active.rect.current.initial.left;
      }

      // Handle unnesting - either via ref flag OR via delta detection at drop time
      const shouldUnnest = (isUnnestingRef.current || actualDeltaX < UNNEST_THRESHOLD_PX) && activeTask?.parentId;

      if (shouldUnnest && activeTask?.parentId) {
        // Move task to grandparent (or root if parent is at root)
        const parentTask = taskMap.get(activeTask.parentId);
        const grandparentId = parentTask?.parentId; // undefined for root level

        // Find position after parent in grandparent's children
        const grandparentChildren = tasksWithDepth.filter((t) => t.parentId === grandparentId);
        const parentIndex = grandparentChildren.findIndex((t) => t.id === activeTask.parentId);
        const newPosition = parentIndex + 1;

        moveTask(String(active.id), newPosition, grandparentId);

        setActiveId(null);
        setNestingTarget(null);
        isUnnestingRef.current = false;
        setIsUnnestingVisual(false);
        return;
      }

      if (!over || active.id === over.id) {
        setActiveId(null);
        setNestingTarget(null);
        isUnnestingRef.current = false;
        setIsUnnestingVisual(false);
        return;
      }

      const overTask = taskMap.get(String(over.id));

      if (!activeTask || !overTask) {
        setActiveId(null);
        setNestingTarget(null);
        isUnnestingRef.current = false;
        return;
      }

      if (nestingTarget === over.id) {
        // Nesting: make active a child of over
        const childCount = tasksWithDepth.filter((t) => t.parentId === over.id).length;
        moveTask(String(active.id), childCount, String(over.id));
      } else {
        // Simple reorder: move active to over's position
        const overParentId = overTask.parentId;
        const siblings = tasksWithDepth.filter((t) => t.parentId === overParentId);
        const overIndex = siblings.findIndex((t) => t.id === over.id);

        if (activeTask.parentId !== overParentId) {
          moveTask(String(active.id), overIndex, overParentId);
        } else {
          const currentIndex = siblings.findIndex((t) => t.id === active.id);
          const adjustedIndex = currentIndex < overIndex ? overIndex : overIndex;
          moveTask(String(active.id), adjustedIndex, overParentId);
        }
      }

      setActiveId(null);
      setNestingTarget(null);
      isUnnestingRef.current = false;
    },
    [taskMap, tasksWithDepth, nestingTarget, moveTask]
  );

  const handleDragCancel = useCallback(() => {
    setActiveId(null);
    setNestingTarget(null);
    isUnnestingRef.current = false;
  }, []);

  const handleAddTask = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (newTaskContent.trim()) {
        addTask(newTaskContent.trim());
        setNewTaskContent('');
        inputRef.current?.focus();
      }
    },
    [newTaskContent, addTask]
  );

  const handleInputKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        if (newTaskContent.trim()) {
          addTask(newTaskContent.trim());
          setNewTaskContent('');
        }
      }
    },
    [newTaskContent, addTask]
  );

  return (
    <div className="flex flex-col h-full" onClick={(e) => e.stopPropagation()}>
      {/* Add task input */}
      <form onSubmit={handleAddTask} className="flex-shrink-0 mb-2">
        <input
          ref={inputRef}
          data-space-task-input={spaceId}
          type="text"
          value={newTaskContent}
          onChange={(e) => setNewTaskContent(e.target.value)}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={handleInputKeyDown}
          placeholder="Add a task..."
          className={cn(
            'w-full bg-muted/50 border-0 rounded-lg px-3 py-2',
            'text-xs text-foreground placeholder:text-muted-foreground',
            'focus:outline-none focus:ring-1 focus:ring-ring',
            'transition-colors'
          )}
        />
      </form>

      {/* Tasks list */}
      <ScrollArea className="flex-1 min-h-0">
        {tasksWithDepth.length > 0 ? (
          <DndContext
            sensors={sensors}
            collisionDetection={pointerWithin}
            onDragStart={handleDragStart}
            onDragMove={handleDragMove}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
            measuring={{
              droppable: {
                strategy: MeasuringStrategy.Always,
              },
            }}
          >
            <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
              <div className="space-y-px pb-2 pr-2">
                {tasksWithDepth.map((task) => (
                  <SortableTaskRow
                    key={task.id}
                    task={task}
                    isNestTarget={nestingTarget === task.id}
                    isDragging={activeId === task.id}
                    onToggle={toggleTask}
                    onUpdate={updateTaskContent}
                    onArchive={archiveTask}
                    onToggleFavourite={toggleFavourite}
                    onMoveToSpace={moveToSpace}
                  />
                ))}
              </div>
            </SortableContext>

            {/* Drag overlay */}
            <DragOverlay dropAnimation={null}>
              {activeTask ? <TaskDragPreview task={activeTask} isNesting={!!nestingTarget} isUnnesting={isUnnestingVisual} /> : null}
            </DragOverlay>
          </DndContext>
        ) : (
          <p className="text-xs text-center py-4 text-muted-foreground">No tasks yet</p>
        )}
      </ScrollArea>
    </div>
  );
}
