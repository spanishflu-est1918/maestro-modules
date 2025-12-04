/**
 * Kanban Card Component
 *
 * Displays a task in the Kanban board.
 * Double-click opens a quick detail popover.
 */

import { useState, useCallback } from 'react';
import { cn } from '@/lib/utils';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import type { Task } from '../types';
import { PRIORITY_CONFIG, TASK_COLUMNS } from '../types';
import { tasksActions } from '../store';

interface KanbanCardProps {
  task: Task;
  onClick?: () => void;
  isDragging?: boolean;
  isPlaceholder?: boolean;
}

export function KanbanCard({ task, onClick, isDragging, isPlaceholder }: KanbanCardProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [editedTitle, setEditedTitle] = useState(task.title);
  const [editedDescription, setEditedDescription] = useState(task.description || '');

  const isActive = task.status === 'in-progress';
  const isDone = task.status === 'done';
  const priorityConfig = PRIORITY_CONFIG[task.priority];

  const handleDoubleClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setEditedTitle(task.title);
    setEditedDescription(task.description || '');
    setIsOpen(true);
  }, [task.title, task.description]);

  const handleSave = useCallback(() => {
    if (editedTitle.trim() !== task.title || editedDescription !== (task.description || '')) {
      tasksActions.updateTask(task.id, {
        title: editedTitle.trim() || task.title,
        description: editedDescription || undefined,
      });
    }
    setIsOpen(false);
  }, [task.id, task.title, task.description, editedTitle, editedDescription]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
    }
  }, []);

  const currentColumn = TASK_COLUMNS.find(c => c.id === task.status);

  const cardContent = (
    <div
      data-testid="kanban-card"
      data-task-id={task.id}
      data-task-status={task.status}
      onClick={onClick}
      onDoubleClick={handleDoubleClick}
      className={cn(
        'kanban-card px-2.5 py-2 rounded-lg',
        'bg-background/50 border border-border',
        'cursor-pointer hover:border-border/80 hover:bg-background/80',
        'transition-all duration-200',
        isActive && 'border-primary shadow-lg shadow-primary/20',
        isDone && 'opacity-60',
        isDragging && 'shadow-2xl scale-105 rotate-2 border-primary/50 bg-background',
        isPlaceholder && 'border-dashed border-muted-foreground/30 bg-muted/20'
      )}
    >
      {/* Title with priority */}
      <div className="flex items-start gap-1.5">
        {/* Priority indicator */}
        {priorityConfig.emoji && (
          <span className="text-xs flex-shrink-0" title={priorityConfig.label}>
            {priorityConfig.emoji}
          </span>
        )}

        {/* Title */}
        <h4
          className={cn(
            'text-xs font-medium text-foreground flex-1 leading-snug',
            isDone && 'line-through text-muted-foreground'
          )}
        >
          {task.title}
        </h4>
      </div>

      {/* Description preview */}
      {task.description && (
        <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
          {task.description}
        </p>
      )}

      {/* Labels */}
      {task.labels.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1.5">
          {task.labels.map((label) => (
            <span
              key={label}
              className="text-[9px] px-1.5 py-0.5 bg-muted rounded text-muted-foreground"
            >
              {label}
            </span>
          ))}
        </div>
      )}

      {/* Status indicator */}
      {isActive && (
        <div className="flex items-center gap-1 mt-1.5">
          <span className="relative flex h-1.5 w-1.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary"></span>
          </span>
          <span className="text-[9px] text-primary">In Progress</span>
        </div>
      )}
    </div>
  );

  if (isDragging || isPlaceholder) {
    return cardContent;
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        {cardContent}
      </PopoverTrigger>
      <PopoverContent
        className="w-72 p-3"
        side="right"
        align="start"
        onKeyDown={handleKeyDown}
      >
        <div className="space-y-3">
          {/* Header with status */}
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
              {currentColumn?.title || task.status}
            </span>
            {priorityConfig.emoji && (
              <span className="text-xs" title={priorityConfig.label}>
                {priorityConfig.emoji} {priorityConfig.label}
              </span>
            )}
          </div>

          {/* Editable title */}
          <input
            type="text"
            value={editedTitle}
            onChange={(e) => setEditedTitle(e.target.value)}
            onBlur={handleSave}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSave();
              }
              handleKeyDown(e);
            }}
            className={cn(
              'w-full bg-transparent text-sm font-medium',
              'border-0 border-b border-transparent',
              'focus:border-border focus:outline-none',
              'transition-colors px-0 py-1'
            )}
            autoFocus
          />

          {/* Editable description */}
          <div>
            <label className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-1 block">
              Notes
            </label>
            <Textarea
              value={editedDescription}
              onChange={(e) => setEditedDescription(e.target.value)}
              onBlur={handleSave}
              onKeyDown={handleKeyDown}
              placeholder="Add notes..."
              className="min-h-[80px] text-xs resize-none"
            />
          </div>

          {/* Labels */}
          {task.labels.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {task.labels.map((label) => (
                <span
                  key={label}
                  className="text-[10px] px-2 py-0.5 bg-muted rounded-full text-muted-foreground"
                >
                  {label}
                </span>
              ))}
            </div>
          )}

          {/* Metadata */}
          <div className="text-[10px] text-muted-foreground/60 pt-2 border-t border-border/50">
            Created {new Date(task.createdAt).toLocaleDateString()}
            {task.completedAt && (
              <> · Completed {new Date(task.completedAt).toLocaleDateString()}</>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
