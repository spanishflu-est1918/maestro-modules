/**
 * Tasks Embedded View
 *
 * Redesigned task list with:
 * - Drag handle (grip icon) instead of full-task drag
 * - Subtask nesting by dragging onto another task
 * - Visual indentation for hierarchy
 */

import { useState, useCallback, useRef, useEffect, memo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { DragEndEvent, DragStartEvent, DragOverEvent, UniqueIdentifier } from '@dnd-kit/core';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
  MeasuringStrategy,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Check, Trash2, Star, GripVertical } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useTasksData } from './hooks';
import type { TaskWithDepth } from '@/stores/workspace-tasks.store';
import type { ModuleProps } from '@/lib/module-types';

// Constants for nesting
const INDENT_PX = 20;
const MAX_DEPTH = 3;

// Drop zone types
type DropZone = 'before' | 'inside' | 'after';

interface TasksEmbeddedProps extends ModuleProps {
  compact?: boolean;
}

export function TasksEmbedded({ spaceId }: TasksEmbeddedProps) {
  const [newTaskContent, setNewTaskContent] = useState('');
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null);
  const [overId, setOverId] = useState<UniqueIdentifier | null>(null);
  const [dropZone, setDropZone] = useState<DropZone | null>(null);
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
  } = useTasksData(spaceId);

  // Find active task for drag overlay
  const activeTask = activeId ? tasksWithDepth.find((t) => t.id === activeId) : null;

  // DnD sensors - only activate from drag handle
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

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(event.active.id);
  }, []);

  const handleDragOver = useCallback(
    (event: DragOverEvent) => {
      const { over, active, delta } = event;

      if (!over || over.id === active.id) {
        setOverId(null);
        setDropZone(null);
        return;
      }

      setOverId(over.id);

      // Calculate current pointer position using initial position + delta
      const initialY = event.activatorEvent instanceof PointerEvent
        ? event.activatorEvent.clientY
        : 0;
      const currentY = initialY + delta.y;

      // Get the over element's rect
      const overRect = over.rect;

      // Calculate relative position within the over element
      const relativeY = overRect.height > 0
        ? (currentY - overRect.top) / overRect.height
        : 0.5;

      // Check if we can nest:
      // 1. Target not at max depth
      // 2. Not trying to nest into self or own descendant
      const overTask = tasksWithDepth.find((t) => t.id === over.id);
      const activeTask = tasksWithDepth.find((t) => t.id === active.id);

      const isDescendantOfActive = (checkId: string): boolean => {
        const task = tasksWithDepth.find((t) => t.id === checkId);
        if (!task?.parentId) return false;
        if (task.parentId === active.id) return true;
        return isDescendantOfActive(task.parentId);
      };

      const canNest = overTask
        && overTask.depth < MAX_DEPTH - 1
        && !isDescendantOfActive(over.id as string)
        && activeTask?.parentId !== over.id; // Already a child

      if (relativeY < 0.25) {
        setDropZone('before');
      } else if (relativeY > 0.75) {
        setDropZone('after');
      } else if (canNest) {
        setDropZone('inside');
      } else {
        // Can't nest, default to after
        setDropZone('after');
      }
    },
    [tasksWithDepth]
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;

      if (!over || active.id === over.id) {
        setActiveId(null);
        setOverId(null);
        setDropZone(null);
        return;
      }

      const activeTask = tasksWithDepth.find((t) => t.id === active.id);
      const overTask = tasksWithDepth.find((t) => t.id === over.id);

      if (!activeTask || !overTask) {
        setActiveId(null);
        setOverId(null);
        setDropZone(null);
        return;
      }

      if (dropZone === 'inside') {
        // Nest: make active a child of over
        // Find the index among over's children (append at end)
        const childCount = tasksWithDepth.filter((t) => t.parentId === over.id).length;
        moveTask(active.id as string, childCount, over.id as string);
      } else {
        // Reorder: move active before or after over
        const overParentId = overTask.parentId;
        const siblings = tasksWithDepth.filter((t) => t.parentId === overParentId);
        const overIndex = siblings.findIndex((t) => t.id === over.id);
        const targetIndex = dropZone === 'before' ? overIndex : overIndex + 1;

        // If moving to a different parent or different position
        if (activeTask.parentId !== overParentId) {
          moveTask(active.id as string, targetIndex, overParentId);
        } else {
          // Same parent, just reorder
          const currentIndex = siblings.findIndex((t) => t.id === active.id);
          const adjustedIndex = currentIndex < overIndex ? targetIndex - 1 : targetIndex;
          moveTask(active.id as string, adjustedIndex, overParentId);
        }
      }

      setActiveId(null);
      setOverId(null);
      setDropZone(null);
    },
    [tasksWithDepth, dropZone, moveTask]
  );

  const handleDragCancel = useCallback(() => {
    setActiveId(null);
    setOverId(null);
    setDropZone(null);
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

  const handleInputClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
  }, []);

  return (
    <div className="flex flex-col h-full" onClick={(e) => e.stopPropagation()}>
      {/* Add new task input */}
      <form onSubmit={handleAddTask} className="flex-shrink-0 mb-2">
        <input
          ref={inputRef}
          data-space-task-input={spaceId}
          type="text"
          value={newTaskContent}
          onChange={(e) => setNewTaskContent(e.target.value)}
          onClick={handleInputClick}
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

      {/* Tasks list - scrollable */}
      <ScrollArea className="flex-1 min-h-0">
        {tasksWithDepth.length > 0 ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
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
            <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
              <div className="space-y-0.5 pb-2 pr-2">
                <AnimatePresence initial={false}>
                  {tasksWithDepth.map((task) => (
                    <SortableTaskItem
                      key={task.id}
                      task={task}
                      isOver={overId === task.id}
                      dropZone={overId === task.id ? dropZone : null}
                      isDragging={activeId === task.id}
                      onToggle={toggleTask}
                      onUpdate={updateTaskContent}
                      onArchive={archiveTask}
                      onToggleFavourite={toggleFavourite}
                    />
                  ))}
                </AnimatePresence>
              </div>
            </SortableContext>

            {/* Drag overlay - ghost that follows cursor */}
            <DragOverlay dropAnimation={null}>
              {activeTask ? (
                <TaskItemGhost task={activeTask} />
              ) : null}
            </DragOverlay>
          </DndContext>
        ) : (
          <p className="text-xs text-center py-4 text-muted-foreground">No tasks yet</p>
        )}
      </ScrollArea>
    </div>
  );
}

interface TaskActionsProps {
  onToggle: (taskId: string) => void;
  onUpdate: (taskId: string, content: string) => void;
  onArchive: (taskId: string) => void;
  onToggleFavourite: (taskId: string) => void;
}

interface SortableTaskItemProps extends TaskActionsProps {
  task: TaskWithDepth;
  isOver: boolean;
  dropZone: DropZone | null;
  isDragging: boolean;
}

const SortableTaskItem = memo(function SortableTaskItem({
  task,
  isOver,
  dropZone,
  isDragging,
  onToggle,
  onUpdate,
  onArchive,
  onToggleFavourite,
}: SortableTaskItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
  } = useSortable({
    id: task.id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes}>
      {/* Drop indicator - before */}
      {isOver && dropZone === 'before' && (
        <div
          className="h-0.5 bg-primary rounded-full mx-2 -mt-0.5 mb-0.5"
          style={{ marginLeft: 8 + task.depth * INDENT_PX }}
        />
      )}

      <TaskItem
        task={task}
        isDragging={isDragging}
        isDropTarget={isOver && dropZone === 'inside'}
        dragHandleRef={setActivatorNodeRef}
        dragHandleProps={listeners}
        onToggle={onToggle}
        onUpdate={onUpdate}
        onArchive={onArchive}
        onToggleFavourite={onToggleFavourite}
      />

      {/* Drop indicator - after */}
      {isOver && dropZone === 'after' && (
        <div
          className="h-0.5 bg-primary rounded-full mx-2 mt-0.5 -mb-0.5"
          style={{ marginLeft: 8 + task.depth * INDENT_PX }}
        />
      )}
    </div>
  );
});

interface TaskItemProps extends TaskActionsProps {
  task: TaskWithDepth;
  isDragging?: boolean;
  isDropTarget?: boolean;
  dragHandleRef?: (node: HTMLElement | null) => void;
  dragHandleProps?: Record<string, unknown>;
}

const TaskItem = memo(function TaskItem({
  task,
  isDragging,
  isDropTarget,
  dragHandleRef,
  dragHandleProps,
  onToggle,
  onUpdate,
  onArchive,
  onToggleFavourite,
}: TaskItemProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(task.content);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleToggle = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!isEditing) {
        onToggle(task.id);
      }
    },
    [task.id, isEditing, onToggle]
  );

  const handleStartEdit = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      setEditValue(task.content);
      setIsEditing(true);
    },
    [task.content]
  );

  const handleSave = useCallback(() => {
    const trimmed = editValue.trim();
    if (trimmed && trimmed !== task.content) {
      onUpdate(task.id, trimmed);
    }
    setIsEditing(false);
  }, [editValue, task.id, task.content, onUpdate]);

  const handleCancel = useCallback(() => {
    setEditValue(task.content);
    setIsEditing(false);
  }, [task.content]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        handleSave();
      } else if (e.key === 'Escape') {
        handleCancel();
      }
    },
    [handleSave, handleCancel]
  );

  const handleDelete = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onArchive(task.id);
    },
    [task.id, onArchive]
  );

  const handleToggleFavourite = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onToggleFavourite(task.id);
    },
    [task.id, onToggleFavourite]
  );

  // Calculate indentation
  const indentStyle = {
    paddingLeft: 8 + task.depth * INDENT_PX,
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ duration: 0.2 }}
      className={cn(
        'group/task flex items-center gap-1.5 pr-2 py-1.5 rounded-md transition-all',
        'bg-muted/30 hover:bg-muted/50',
        isDragging && 'opacity-50',
        isDropTarget && 'ring-2 ring-primary ring-inset bg-primary/10'
      )}
      style={indentStyle}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Drag handle */}
      <div
        ref={dragHandleRef}
        {...dragHandleProps}
        className={cn(
          'flex-shrink-0 p-0.5 rounded cursor-grab active:cursor-grabbing transition-opacity',
          'text-muted-foreground/40 hover:text-muted-foreground',
          isHovered ? 'opacity-100' : 'opacity-0'
        )}
      >
        <GripVertical className="w-3.5 h-3.5" />
      </div>

      {/* Checkbox */}
      <div
        onClick={handleToggle}
        className={cn(
          'flex-shrink-0 w-4 h-4 rounded border-2 transition-all cursor-pointer',
          'flex items-center justify-center',
          task.completed
            ? 'bg-primary border-primary'
            : 'border-muted-foreground/30 hover:border-muted-foreground/50'
        )}
      >
        {task.completed && <Check className="w-3 h-3 text-primary-foreground" strokeWidth={3} />}
      </div>

      {/* Content - editable */}
      {isEditing ? (
        <input
          ref={inputRef}
          type="text"
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleSave}
          onClick={(e) => e.stopPropagation()}
          className="flex-1 bg-transparent text-xs text-foreground outline-none min-w-0"
        />
      ) : (
        <span
          onClick={handleStartEdit}
          className={cn(
            'flex-1 text-xs leading-relaxed break-words cursor-text',
            task.completed ? 'line-through text-muted-foreground' : 'text-foreground'
          )}
        >
          {task.content}
        </span>
      )}

      {/* Action buttons - visible on hover or when favourited */}
      <AnimatePresence>
        {(isHovered || task.isFavourited) && !isEditing && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.1 }}
            className="flex items-center gap-0.5"
          >
            <button
              onClick={handleToggleFavourite}
              className={cn(
                'flex-shrink-0 p-1 rounded transition-colors',
                task.isFavourited
                  ? 'text-amber-400 hover:text-amber-500'
                  : 'text-muted-foreground hover:text-amber-400 hover:bg-amber-400/10'
              )}
              title={task.isFavourited ? 'Remove from favourites' : 'Add to favourites'}
            >
              <Star className={cn('w-3 h-3', task.isFavourited && 'fill-current')} />
            </button>
            {isHovered && (
              <button
                onClick={handleDelete}
                className="flex-shrink-0 p-1 rounded transition-colors text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
});

// Ghost component shown during drag
function TaskItemGhost({ task }: { task: TaskWithDepth }) {
  return (
    <div
      className={cn(
        'flex items-center gap-1.5 px-2 py-1.5 rounded-md',
        'bg-background/95 shadow-lg border border-border',
        'backdrop-blur-sm'
      )}
      style={{ paddingLeft: 8 + task.depth * INDENT_PX }}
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
    </div>
  );
}
