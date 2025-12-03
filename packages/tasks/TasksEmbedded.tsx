/**
 * Tasks Embedded View
 *
 * Simple task list for the SpaceCard. Displays tasks with drag-and-drop
 * reordering, completion, and favouriting.
 */

import { useState, useCallback, useRef, useEffect, memo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type {
  DragEndEvent} from '@dnd-kit/core';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Check, Trash2, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useTasksData } from './hooks';
import type { WorkspaceTask } from '@/stores/workspace-tasks.store';
import type { ModuleProps } from '@/lib/module-types';

interface TasksEmbeddedProps extends ModuleProps {
  compact?: boolean;
}

export function TasksEmbedded({ spaceId }: TasksEmbeddedProps) {
  const [newTaskContent, setNewTaskContent] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  
  // Use module hook for data access
  const {
    tasks,
    taskIds,
    addTask,
    reorderTasks,
    toggleTask,
    updateTaskContent,
    archiveTask,
    toggleFavourite,
  } = useTasksData(spaceId);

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

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;

      if (over && active.id !== over.id) {
        const oldIndex = taskIds.indexOf(active.id as string);
        const newIndex = taskIds.indexOf(over.id as string);
        const newOrder = arrayMove(taskIds, oldIndex, newIndex);
        reorderTasks(newOrder);
      }
    },
    [taskIds, reorderTasks]
  );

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
        {tasks.length > 0 ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
              <div className="space-y-1 pb-2 pr-2">
                <AnimatePresence initial={false}>
                  {tasks.map((task) => (
                    <SortableTaskItem
                      key={task.id}
                      task={task}
                      onToggle={toggleTask}
                      onUpdate={updateTaskContent}
                      onArchive={archiveTask}
                      onToggleFavourite={toggleFavourite}
                    />
                  ))}
                </AnimatePresence>
              </div>
            </SortableContext>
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
  task: WorkspaceTask;
}

const SortableTaskItem = memo(function SortableTaskItem({
  task,
  onToggle,
  onUpdate,
  onArchive,
  onToggleFavourite,
}: SortableTaskItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 10 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <TaskItem
        task={task}
        isDragging={isDragging}
        onToggle={onToggle}
        onUpdate={onUpdate}
        onArchive={onArchive}
        onToggleFavourite={onToggleFavourite}
      />
    </div>
  );
});

interface TaskItemProps extends TaskActionsProps {
  task: WorkspaceTask;
  isDragging?: boolean;
}

const TaskItem = memo(function TaskItem({
  task,
  isDragging,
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

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ duration: 0.2 }}
      className={cn(
        'group/task flex items-start gap-2 px-2 py-1.5 rounded-md transition-colors cursor-grab active:cursor-grabbing',
        'bg-muted/30 hover:bg-muted/50',
        isDragging && 'bg-muted/60 shadow-lg'
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Checkbox */}
      <div
        onClick={handleToggle}
        className={cn(
          'flex-shrink-0 w-4 h-4 mt-0.5 rounded border-2 transition-all cursor-pointer',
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

