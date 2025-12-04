/**
 * Tasks Embedded View (Unified)
 *
 * Compact widget in Space cards showing all active tasks (scrollable).
 *
 * Shows:
 * - All active tasks sorted by priority (drag to reorder)
 * - Checkbox to complete
 * - Priority indicator (emoji)
 * - Count badge: completed/total
 *
 * Actions:
 * - Check/uncheck (toggles done)
 * - Drag to reorder
 * - Quick create (title only, goes to inbox)
 */

import { useState, useCallback, useRef } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
import { CollapsibleWidget } from '@/components/widgets/CollapsibleWidget';
import { useEmbeddedTasks } from './hooks';
import { tasksActions } from './store';
import { PRIORITY_CONFIG } from './types';
import type { Task } from './types';
import type { ModuleProps } from '@/lib/module-types';

interface TasksEmbeddedProps extends ModuleProps {
  compact?: boolean;
}

export function TasksEmbedded({ spaceId }: TasksEmbeddedProps) {
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const {
    surfacedTasks,
    taskIds,
    counts,
    addTask,
    toggleComplete,
    updateTitle,
    archiveTask,
  } = useEmbeddedTasks(spaceId);

  // Drag-and-drop sensors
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
        tasksActions.reorderTasks(spaceId, newOrder);
      }
    },
    [taskIds, spaceId]
  );

  const handleAddTask = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (newTaskTitle.trim()) {
        addTask(newTaskTitle.trim());
        setNewTaskTitle('');
        inputRef.current?.focus();
      }
    },
    [newTaskTitle, addTask]
  );

  const handleInputKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        if (newTaskTitle.trim()) {
          addTask(newTaskTitle.trim());
          setNewTaskTitle('');
        }
      }
    },
    [newTaskTitle, addTask]
  );

  const startEditing = useCallback((task: Task) => {
    setEditingId(task.id);
    setEditValue(task.title);
  }, []);

  const saveEdit = useCallback(() => {
    if (editingId && editValue.trim()) {
      updateTitle(editingId, editValue.trim());
    }
    setEditingId(null);
    setEditValue('');
  }, [editingId, editValue, updateTitle]);

  const handleEditKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        saveEdit();
      } else if (e.key === 'Escape') {
        setEditingId(null);
        setEditValue('');
      }
    },
    [saveEdit]
  );

  return (
    <CollapsibleWidget label="Tasks" icon="CheckSquare">
      <div className="flex flex-col h-full" onClick={(e) => e.stopPropagation()}>
        {/* Header with counts */}
        <div className="flex items-center justify-between mb-2 px-1">
          <span className="text-xs text-muted-foreground">
            {counts.completed}/{counts.total} done
          </span>
        </div>

        {/* Add task input */}
        <form onSubmit={handleAddTask} className="flex-shrink-0 mb-2">
          <input
            ref={inputRef}
            data-space-task-input={spaceId}
            type="text"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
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
          {surfacedTasks.length > 0 ? (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
                <div className="space-y-1 pb-2 pr-2">
                  {surfacedTasks.map((task) => (
                    <SortableTaskRow
                      key={task.id}
                      task={task}
                      isEditing={editingId === task.id}
                      editValue={editValue}
                      onToggle={() => toggleComplete(task.id)}
                      onStartEdit={() => startEditing(task)}
                      onEditChange={setEditValue}
                      onEditKeyDown={handleEditKeyDown}
                      onEditBlur={saveEdit}
                      onArchive={() => archiveTask(task.id)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          ) : (
            <p className="text-xs text-center py-4 text-muted-foreground">
              No tasks yet
            </p>
          )}
        </ScrollArea>
      </div>
    </CollapsibleWidget>
  );
}

// ============================================================================
// Sortable Task Row Component
// ============================================================================

interface TaskRowProps {
  task: Task;
  isEditing: boolean;
  editValue: string;
  onToggle: () => void;
  onStartEdit: () => void;
  onEditChange: (value: string) => void;
  onEditKeyDown: (e: React.KeyboardEvent) => void;
  onEditBlur: () => void;
  onArchive: () => void;
  dragHandleProps?: React.HTMLAttributes<HTMLDivElement>;
  isDragging?: boolean;
}

function SortableTaskRow(props: Omit<TaskRowProps, 'dragHandleProps' | 'isDragging'>) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: props.task.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes}>
      <TaskRow
        {...props}
        dragHandleProps={listeners}
        isDragging={isDragging}
      />
    </div>
  );
}

function TaskRow({
  task,
  isEditing,
  editValue,
  onToggle,
  onStartEdit,
  onEditChange,
  onEditKeyDown,
  onEditBlur,
  onArchive,
  dragHandleProps,
  isDragging,
}: TaskRowProps) {
  const isCompleted = task.status === 'done';
  const priorityConfig = PRIORITY_CONFIG[task.priority];

  return (
    <div
      data-testid="task-row"
      className={cn(
        'group flex items-center gap-2 py-1.5 rounded-md',
        'hover:bg-muted/50 transition-colors',
        isCompleted && 'opacity-60',
        isDragging && 'opacity-50 bg-muted'
      )}
    >
      {/* Drag handle */}
      <div
        data-testid="drag-handle"
        className="cursor-grab opacity-0 group-hover:opacity-100 transition-opacity touch-none"
        {...dragHandleProps}
      >
        <GripVertical className="w-3 h-3 text-muted-foreground" />
      </div>

      {/* Checkbox - subtle styling */}
      <Checkbox
        checked={isCompleted}
        onCheckedChange={onToggle}
        className="h-3.5 w-3.5 flex-shrink-0 border-muted-foreground/40 data-[state=checked]:bg-muted-foreground/60 data-[state=checked]:border-muted-foreground/60"
      />

      {/* Priority indicator */}
      {priorityConfig.emoji && (
        <span className="text-xs flex-shrink-0" title={priorityConfig.label}>
          {priorityConfig.emoji}
        </span>
      )}

      {/* Title */}
      {isEditing ? (
        <input
          type="text"
          value={editValue}
          onChange={(e) => onEditChange(e.target.value)}
          onKeyDown={onEditKeyDown}
          onBlur={onEditBlur}
          onClick={(e) => e.stopPropagation()}
          autoFocus
          className={cn(
            'flex-1 bg-transparent border-0 px-0 py-0',
            'text-xs text-foreground',
            'focus:outline-none focus:ring-0'
          )}
        />
      ) : (
        <span
          className={cn(
            'flex-1 text-xs truncate cursor-pointer',
            isCompleted && 'line-through'
          )}
          onClick={onStartEdit}
        >
          {task.title}
        </span>
      )}

      {/* Status badge for in-progress */}
      {task.status === 'in-progress' && (
        <span className="text-[10px] px-1.5 py-0.5 bg-primary/10 text-primary rounded">
          Active
        </span>
      )}

      {/* Delete button (on hover) */}
      <button
        className={cn(
          'opacity-0 group-hover:opacity-100 transition-opacity',
          'p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive'
        )}
        onClick={(e) => {
          e.stopPropagation();
          onArchive();
        }}
        title="Archive task"
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 6h18" />
          <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
          <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
        </svg>
      </button>
    </div>
  );
}
