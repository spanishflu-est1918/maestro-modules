/**
 * Tasks Embedded View (Linear-Inspired)
 *
 * A refined, minimal task board widget inspired by Linear's design language.
 * Features collapsible status groups with drag-and-drop between them.
 */

import { useState, useCallback, useMemo, useRef } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  closestCenter,
  type DragEndEvent,
  type DragStartEvent,
  type DragOverEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronRight, Circle, CheckCircle2, Loader2, Archive, Star, GripVertical, MoreHorizontal, FolderInput } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { CollapsibleWidget } from '@/components/widgets/CollapsibleWidget';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useKanbanTasks } from './hooks';
import { tasksActions } from './store';
import { PRIORITY_CONFIG, TASK_COLUMNS, type TaskStatus, type Task } from './types';
import { TaskVaultSheet } from './components/TaskVaultSheet';
import type { ModuleProps } from '@/lib/maestro-sdk/types';
import { useSpacesStore } from '@/stores/spaces.store';

interface TasksEmbeddedProps extends ModuleProps {
  compact?: boolean;
}

// Status groups to show (excluding archived)
const EMBEDDED_STATUSES: TaskStatus[] = ['in-progress', 'todo', 'inbox', 'done'];

// Status icons matching Linear's style
const STATUS_ICONS: Record<TaskStatus, typeof Circle> = {
  'inbox': Circle,
  'todo': Circle,
  'in-progress': Loader2,
  'done': CheckCircle2,
  'archived': Archive,
};

// Status colors matching Linear's palette
const STATUS_COLORS: Record<TaskStatus, string> = {
  'in-progress': 'text-yellow-500',
  'todo': 'text-muted-foreground/60',
  'inbox': 'text-muted-foreground/40',
  'done': 'text-violet-400',
  'archived': 'text-muted-foreground/30',
};

// Priority bar colors (left edge indicator)
const PRIORITY_COLORS: Record<string, string> = {
  urgent: 'bg-red-500',
  high: 'bg-orange-500',
  medium: 'bg-yellow-500',
  low: 'bg-blue-500',
  none: 'bg-transparent',
};

export function TasksEmbedded({ spaceId }: TasksEmbeddedProps) {
  // Get data first so we can derive initial state
  const { tasksByColumn, counts, addTask, moveToPosition } = useKanbanTasks(spaceId);

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overContainerId, setOverContainerId] = useState<TaskStatus | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [isVaultOpen, setIsVaultOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Track which groups user has manually collapsed
  const [manuallyCollapsed, setManuallyCollapsed] = useState<Record<TaskStatus, boolean>>({
    'in-progress': false,
    'todo': false,
    'inbox': false,
    'done': true, // Done starts collapsed
    'archived': true,
  });

  // Compute effective expanded state: expand if has tasks AND not manually collapsed
  const effectiveExpandedGroups = useMemo(() => {
    const result: Record<TaskStatus, boolean> = {
      'in-progress': false,
      'todo': false,
      'inbox': false,
      'done': false,
      'archived': false,
    };
    for (const status of EMBEDDED_STATUSES) {
      const hasTasks = (tasksByColumn[status]?.length ?? 0) > 0;
      // Expand if has tasks and not manually collapsed
      result[status] = hasTasks && !manuallyCollapsed[status];
    }
    return result;
  }, [tasksByColumn, manuallyCollapsed]);

  // Drag-and-drop sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Find the active task
  const activeTask = useMemo(() => {
    if (!activeId) return null;
    for (const status of EMBEDDED_STATUSES) {
      const found = tasksByColumn[status]?.find((t) => t.id === activeId);
      if (found) return found;
    }
    return null;
  }, [activeId, tasksByColumn]);

  // Find which container a task belongs to
  const findContainer = useCallback((id: string): TaskStatus | null => {
    // Check if id is a container id
    if (EMBEDDED_STATUSES.includes(id as TaskStatus)) {
      return id as TaskStatus;
    }
    // Find which container has this task
    for (const status of EMBEDDED_STATUSES) {
      const tasks = tasksByColumn[status] || [];
      if (tasks.some((t) => t.id === id)) {
        return status;
      }
    }
    return null;
  }, [tasksByColumn]);

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  }, []);

  const handleDragOver = useCallback((event: DragOverEvent) => {
    const { over } = event;
    if (!over) {
      setOverContainerId(null);
      return;
    }

    const overId = over.id as string;
    const container = findContainer(overId);
    setOverContainerId(container);
  }, [findContainer]);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveId(null);
      setOverContainerId(null);

      if (!over) return;

      const activeTaskId = active.id as string;
      const overId = over.id as string;

      // Find source and target containers
      const sourceContainer = findContainer(activeTaskId);
      const targetContainer = findContainer(overId);

      if (!sourceContainer || !targetContainer) return;

      // Calculate target index
      let targetIndex = 0;
      const targetTasks = tasksByColumn[targetContainer] || [];

      if (overId === targetContainer) {
        // Dropped on container itself - add to end
        targetIndex = targetTasks.length;
      } else {
        // Dropped on a task - insert at that position
        targetIndex = targetTasks.findIndex((t) => t.id === overId);
        if (targetIndex === -1) targetIndex = targetTasks.length;
      }

      // Move the task
      moveToPosition(activeTaskId, targetContainer, targetIndex);
    },
    [tasksByColumn, moveToPosition, findContainer]
  );

  const handleAddTask = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (newTaskTitle.trim()) {
        addTask(newTaskTitle.trim(), 'todo');
        setNewTaskTitle('');
        inputRef.current?.focus();
        // Ensure todo group is not collapsed when adding
        if (manuallyCollapsed.todo) {
          setManuallyCollapsed((prev) => ({ ...prev, todo: false }));
        }
      }
    },
    [newTaskTitle, addTask, manuallyCollapsed.todo]
  );

  const handleInputKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAddTask(e as unknown as React.FormEvent);
      }
    },
    [handleAddTask]
  );

  const toggleGroup = useCallback((status: TaskStatus) => {
    setManuallyCollapsed((prev) => ({ ...prev, [status]: !prev[status] }));
  }, []);

  const openTaskVault = useCallback((taskId: string) => {
    setSelectedTaskId(taskId);
    setIsVaultOpen(true);
  }, []);

  return (
    <>
      <CollapsibleWidget label="Tasks" icon="CheckSquare">
        <div className="flex flex-col h-full -mx-1" onClick={(e) => e.stopPropagation()}>
          {/* Quick add input - Linear style */}
          <form onSubmit={handleAddTask} className="mb-2 px-1">
            <div className="relative group">
              <input
                ref={inputRef}
                data-space-task-input={spaceId}
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={handleInputKeyDown}
                placeholder="Create issue..."
                className={cn(
                  'w-full bg-transparent rounded-md px-2.5 py-1.5',
                  'text-xs text-foreground placeholder:text-muted-foreground/40',
                  'border border-border/30 hover:border-border/50',
                  'focus:outline-none focus:border-primary/50 focus:bg-muted/20',
                  'transition-all duration-150'
                )}
              />
              <div className={cn(
                'absolute right-2 top-1/2 -translate-y-1/2',
                'text-[9px] text-muted-foreground/30 font-mono',
                'opacity-0 group-focus-within:opacity-100 transition-opacity'
              )}>
                ↵
              </div>
            </div>
          </form>

          {/* Status count summary */}
          <div className="flex items-center gap-2 px-2 mb-1.5 text-[10px] text-muted-foreground/50">
            <span>{counts.active} open</span>
            <span className="text-muted-foreground/20">·</span>
            <span>{counts.completed} done</span>
          </div>

          {/* Stacked status groups - Linear style */}
          <ScrollArea className="flex-1 min-h-0">
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDragEnd={handleDragEnd}
            >
              <div className="space-y-0.5 pb-2">
                {EMBEDDED_STATUSES.map((status) => {
                  const tasks = tasksByColumn[status] || [];
                  const column = TASK_COLUMNS.find((c) => c.id === status);
                  const isExpanded = effectiveExpandedGroups[status];

                  // Hide empty groups except todo and in-progress
                  if (tasks.length === 0 && status !== 'todo' && status !== 'in-progress') {
                    return null;
                  }

                  return (
                    <StatusSection
                      key={status}
                      status={status}
                      title={column?.title || status}
                      tasks={tasks}
                      isExpanded={isExpanded}
                      isDragOver={overContainerId === status && activeId !== null}
                      onToggle={() => toggleGroup(status)}
                      onTaskClick={openTaskVault}
                    />
                  );
                })}
              </div>

              {/* Drag overlay */}
              <DragOverlay dropAnimation={null}>
                {activeTask && (
                  <div className="opacity-95 scale-[1.02]">
                    <TaskRow task={activeTask} isDragging />
                  </div>
                )}
              </DragOverlay>
            </DndContext>

            {/* Empty state */}
            {counts.total === 0 && (
              <div className="flex flex-col items-center justify-center py-6 text-center">
                <Circle className="w-6 h-6 text-muted-foreground/20 mb-1.5" strokeWidth={1} />
                <p className="text-[10px] text-muted-foreground/40">No issues</p>
              </div>
            )}
          </ScrollArea>
        </div>
      </CollapsibleWidget>

      {/* Task detail vault sheet */}
      <TaskVaultSheet
        taskId={selectedTaskId}
        open={isVaultOpen}
        onOpenChange={setIsVaultOpen}
      />
    </>
  );
}

// ============================================================================
// Status Section (Droppable container)
// ============================================================================

interface StatusSectionProps {
  status: TaskStatus;
  title: string;
  tasks: Task[];
  isExpanded: boolean;
  isDragOver: boolean;
  onToggle: () => void;
  onTaskClick: (taskId: string) => void;
}

function StatusSection({
  status,
  title,
  tasks,
  isExpanded,
  isDragOver,
  onToggle,
  onTaskClick,
}: StatusSectionProps) {
  // Make the entire section a droppable target
  const { setNodeRef, isOver } = useDroppable({
    id: status,
  });

  const taskIds = useMemo(() => tasks.map((t) => t.id), [tasks]);
  const isDropTarget = isDragOver || isOver;

  const StatusIcon = STATUS_ICONS[status];
  const statusColor = STATUS_COLORS[status];

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'rounded-md overflow-hidden transition-all duration-150',
        isDropTarget && 'bg-primary/5 ring-1 ring-primary/20'
      )}
    >
      {/* Section header */}
      <button
        onClick={onToggle}
        className={cn(
          'w-full flex items-center gap-1.5 px-2 py-1',
          'hover:bg-muted/30 transition-colors duration-100',
          'group'
        )}
      >
        <ChevronRight
          className={cn(
            'w-3 h-3 text-muted-foreground/40 transition-transform duration-150',
            isExpanded && 'rotate-90'
          )}
        />
        <StatusIcon
          className={cn('w-3 h-3', statusColor)}
          strokeWidth={status === 'in-progress' ? 2.5 : 2}
        />
        <span className="text-[11px] font-semibold text-foreground flex-1 text-left">
          {title}
        </span>
        <span className={cn(
          'text-[10px] tabular-nums',
          tasks.length > 0 ? 'text-muted-foreground/50' : 'text-muted-foreground/30'
        )}>
          {tasks.length}
        </span>
      </button>

      {/* Task list */}
      {isExpanded && (
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          <div className="pl-5 pr-1 pb-1">
            {tasks.length > 0 ? (
              <div className="space-y-px">
                {tasks.map((task) => (
                  <SortableTaskRow
                    key={task.id}
                    task={task}
                    onClick={() => onTaskClick(task.id)}
                  />
                ))}
              </div>
            ) : (
              <div className={cn(
                'py-2 text-center text-[9px] text-muted-foreground/30',
                'border border-dashed border-border/20 rounded mx-1',
                isDropTarget && 'border-primary/30 bg-primary/5 text-primary/50'
              )}>
                {isDropTarget ? 'Drop here' : 'Empty'}
              </div>
            )}
          </div>
        </SortableContext>
      )}
    </div>
  );
}

// ============================================================================
// Sortable Task Row
// ============================================================================

interface SortableTaskRowProps {
  task: Task;
  onClick: () => void;
}

function SortableTaskRow({ task, onClick }: SortableTaskRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  if (isDragging) {
    return (
      <div ref={setNodeRef} style={style} className="opacity-30">
        <TaskRow task={task} isPlaceholder onClick={onClick} />
      </div>
    );
  }

  return (
    <div ref={setNodeRef} style={style}>
      <TaskRow
        task={task}
        onClick={onClick}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

// ============================================================================
// Task Row (Compact Linear-style)
// ============================================================================

interface TaskRowProps {
  task: Task;
  onClick?: () => void;
  isDragging?: boolean;
  isPlaceholder?: boolean;
  dragHandleProps?: Record<string, unknown>;
}

function TaskRow({ task, onClick, isDragging, isPlaceholder, dragHandleProps }: TaskRowProps) {
  const isCompleted = task.status === 'done';
  const priorityColor = PRIORITY_COLORS[task.priority];
  const hasHighPriority = task.priority === 'urgent' || task.priority === 'high';
  const { spaces } = useSpacesStore();

  // Get spaces for move-to menu (excluding current space)
  const availableSpaces = useMemo(() => {
    return Object.values(spaces).filter(s => s.id !== task.spaceId && !s.archived);
  }, [spaces, task.spaceId]);

  const handleToggleComplete = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    tasksActions.toggleComplete(task.id);
  }, [task.id]);

  const handleToggleFavourite = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    tasksActions.toggleFavourite(task.id);
  }, [task.id]);

  const handleArchive = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    tasksActions.archiveTask(task.id);
  }, [task.id]);

  const handleMoveToSpace = useCallback((newSpaceId: string) => {
    tasksActions.moveToSpace(task.id, newSpaceId);
  }, [task.id]);

  const StatusIcon = STATUS_ICONS[task.status];
  const statusColor = STATUS_COLORS[task.status];

  return (
    <div
      onClick={onClick}
      data-testid="task-row"
      className={cn(
        'group flex items-center gap-1.5 px-1.5 py-1 rounded cursor-pointer',
        'hover:bg-muted/30 transition-all duration-100',
        'relative',
        isCompleted && 'opacity-40',
        isDragging && 'bg-background shadow-lg border border-border/50 scale-[1.02]',
        isPlaceholder && 'border border-dashed border-muted-foreground/20 bg-muted/10'
      )}
    >
      {/* Drag handle */}
      {dragHandleProps && (
        <div
          data-testid="drag-handle"
          className="flex-shrink-0 cursor-grab opacity-0 group-hover:opacity-50 hover:opacity-100 transition-opacity"
          {...dragHandleProps}
        >
          <GripVertical className="w-3 h-3 text-muted-foreground" />
        </div>
      )}

      {/* Priority bar - left edge indicator */}
      {hasHighPriority && (
        <div className={cn(
          'absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-2.5 rounded-full',
          priorityColor
        )} />
      )}

      {/* Status circle - clickable to toggle (checkbox role for tests) */}
      <button
        role="checkbox"
        aria-checked={isCompleted}
        onClick={handleToggleComplete}
        className="flex-shrink-0 hover:opacity-70 transition-opacity"
      >
        <StatusIcon
          className={cn('w-3 h-3', statusColor)}
          strokeWidth={task.status === 'in-progress' ? 2.5 : 1.5}
        />
      </button>

      {/* Priority emoji for medium/low */}
      {task.priority !== 'none' && task.priority !== 'urgent' && task.priority !== 'high' && (
        <span className="text-[9px] flex-shrink-0 opacity-50">
          {PRIORITY_CONFIG[task.priority].emoji}
        </span>
      )}

      {/* Title - smaller for hierarchy */}
      <span
        className={cn(
          'flex-1 text-[11px] truncate',
          isCompleted ? 'text-muted-foreground line-through' : 'text-foreground/80'
        )}
      >
        {task.title}
      </span>

      {/* Labels as dots */}
      {task.labels.length > 0 && (
        <div className="flex items-center gap-0.5 flex-shrink-0">
          {task.labels.slice(0, 2).map((label) => (
            <span
              key={label}
              className="w-1.5 h-1.5 rounded-full bg-muted-foreground/30"
              title={label}
            />
          ))}
          {task.labels.length > 2 && (
            <span className="text-[8px] text-muted-foreground/30">
              +{task.labels.length - 2}
            </span>
          )}
        </div>
      )}

      {/* Favourite star - interactive toggle */}
      <button
        onClick={handleToggleFavourite}
        title={task.isFavourited ? 'Remove from favourites' : 'Add to favourites'}
        className={cn(
          'flex-shrink-0 p-0.5 rounded transition-all',
          task.isFavourited
            ? 'text-amber-400 hover:text-amber-500'
            : 'text-muted-foreground/30 opacity-0 group-hover:opacity-100 hover:text-amber-400'
        )}
      >
        <Star
          className="w-3 h-3"
          fill={task.isFavourited ? 'currentColor' : 'none'}
          strokeWidth={1.5}
        />
      </button>

      {/* Archive button */}
      <button
        onClick={handleArchive}
        title="Archive task"
        className={cn(
          'flex-shrink-0 p-0.5 rounded transition-all',
          'text-muted-foreground/30 opacity-0 group-hover:opacity-100 hover:text-foreground'
        )}
      >
        <Archive className="w-3 h-3" />
      </button>

      {/* More options dropdown */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            data-testid="task-more-options"
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'flex-shrink-0 p-0.5 rounded transition-all',
              'text-muted-foreground/30 opacity-0 group-hover:opacity-100 hover:text-foreground'
            )}
          >
            <MoreHorizontal className="w-3 h-3" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
          <DropdownMenuItem onClick={handleArchive}>
            <Archive className="w-4 h-4 mr-2" />
            Archive
          </DropdownMenuItem>
          {availableSpaces.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuSub>
                <DropdownMenuSubTrigger data-testid="move-to-trigger">
                  <FolderInput className="w-4 h-4 mr-2" />
                  Move to...
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {availableSpaces.map((space) => (
                    <DropdownMenuItem
                      key={space.id}
                      data-testid={`move-to-${space.name.toLowerCase().replace(/\s+/g, '-')}`}
                      onClick={() => handleMoveToSpace(space.id)}
                    >
                      <span className="mr-2">{space.icon || '📁'}</span>
                      {space.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
