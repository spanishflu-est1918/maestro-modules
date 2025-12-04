/**
 * Task Detail Panel Component
 *
 * Slide-in panel for editing task details.
 * Shows: title, status, priority, labels, description, timestamps.
 */

import { useState, useCallback } from 'react';
import { X, Trash2, Archive, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useTaskDetail } from '../hooks';
import {
  TASK_COLUMNS,
  PRIORITY_CONFIG,
  type TaskPriority,
} from '../types';

interface TaskDetailPanelProps {
  taskId: string;
  onClose: () => void;
}

export function TaskDetailPanel({ taskId, onClose }: TaskDetailPanelProps) {
  const {
    task,
    updateTask,
    setStatus,
    setPriority,
    addLabel,
    removeLabel,
    archiveTask,
    deleteTask,
  } = useTaskDetail(taskId);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState('');
  // Track which task we're editing to reset description when task changes
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [descriptionValue, setDescriptionValue] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [showLabelInput, setShowLabelInput] = useState(false);

  // Reset description when switching to a different task (not on every task update)
  if (taskId !== editingTaskId) {
    setEditingTaskId(taskId);
    setDescriptionValue(task?.description || '');
  }

  const handleTitleEdit = useCallback(() => {
    if (task) {
      setTitleValue(task.title);
      setEditingTitle(true);
    }
  }, [task]);

  const handleTitleSave = useCallback(() => {
    if (titleValue.trim() && task) {
      updateTask({ title: titleValue.trim() });
    }
    setEditingTitle(false);
  }, [titleValue, task, updateTask]);

  const handleTitleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleTitleSave();
      } else if (e.key === 'Escape') {
        setEditingTitle(false);
      }
    },
    [handleTitleSave]
  );

  const handleDescriptionSave = useCallback(() => {
    updateTask({ description: descriptionValue || undefined });
  }, [descriptionValue, updateTask]);

  const handleAddLabel = useCallback(() => {
    if (newLabel.trim()) {
      addLabel(newLabel.trim());
      setNewLabel('');
      setShowLabelInput(false);
    }
  }, [newLabel, addLabel]);

  const handleLabelKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAddLabel();
      } else if (e.key === 'Escape') {
        setShowLabelInput(false);
        setNewLabel('');
      }
    },
    [handleAddLabel]
  );

  const handleArchive = useCallback(() => {
    archiveTask();
    onClose();
  }, [archiveTask, onClose]);

  const handleDelete = useCallback(() => {
    deleteTask();
    onClose();
    setShowDeleteConfirm(false);
  }, [deleteTask, onClose]);

  if (!task) {
    return null;
  }

  const formatDate = (date: Date | undefined) => {
    if (!date) return 'N/A';
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <>
      <div className="w-80 border-l border-border bg-background flex flex-col h-full">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3 className="text-sm font-semibold">Task Details</h3>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <ScrollArea className="flex-1">
          <div className="p-4 space-y-4">
            {/* Title */}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                Title
              </label>
              {editingTitle ? (
                <input
                  type="text"
                  value={titleValue}
                  onChange={(e) => setTitleValue(e.target.value)}
                  onKeyDown={handleTitleKeyDown}
                  onBlur={handleTitleSave}
                  autoFocus
                  className={cn(
                    'w-full px-2 py-1.5 text-sm',
                    'bg-muted border border-border rounded',
                    'focus:outline-none focus:ring-1 focus:ring-ring'
                  )}
                />
              ) : (
                <div
                  onClick={handleTitleEdit}
                  className="px-2 py-1.5 text-sm cursor-pointer hover:bg-muted rounded transition-colors"
                >
                  {task.title}
                </div>
              )}
            </div>

            {/* Status */}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                Status
              </label>
              <Select value={task.status} onValueChange={setStatus}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TASK_COLUMNS.map((col) => (
                    <SelectItem key={col.id} value={col.id}>
                      {col.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Priority */}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                Priority
              </label>
              <Select value={task.priority} onValueChange={setPriority}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.entries(PRIORITY_CONFIG) as [TaskPriority, typeof PRIORITY_CONFIG[TaskPriority]][]).map(
                    ([key, config]) => (
                      <SelectItem key={key} value={key}>
                        <span className="flex items-center gap-2">
                          {config.emoji && <span>{config.emoji}</span>}
                          {config.label}
                        </span>
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
            </div>

            {/* Labels */}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                Labels
              </label>
              <div className="flex flex-wrap gap-1">
                {task.labels.map((label) => (
                  <span
                    key={label}
                    className="group text-xs px-2 py-0.5 bg-muted rounded text-muted-foreground flex items-center gap-1"
                  >
                    {label}
                    <button
                      onClick={() => removeLabel(label)}
                      className="opacity-0 group-hover:opacity-100 hover:text-destructive transition-opacity"
                    >
                      <X size={10} />
                    </button>
                  </span>
                ))}
                {showLabelInput ? (
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    onKeyDown={handleLabelKeyDown}
                    onBlur={() => {
                      if (!newLabel.trim()) {
                        setShowLabelInput(false);
                      }
                    }}
                    autoFocus
                    placeholder="Label name..."
                    className={cn(
                      'text-xs px-2 py-0.5 w-24',
                      'bg-muted border border-border rounded',
                      'focus:outline-none focus:ring-1 focus:ring-ring'
                    )}
                  />
                ) : (
                  <button
                    onClick={() => setShowLabelInput(true)}
                    className="text-xs px-2 py-0.5 border border-dashed border-border rounded text-muted-foreground hover:text-foreground hover:border-border/80 transition-colors flex items-center gap-1"
                  >
                    <Plus size={10} />
                    Add
                  </button>
                )}
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                Description
              </label>
              <textarea
                value={descriptionValue}
                onChange={(e) => setDescriptionValue(e.target.value)}
                onBlur={handleDescriptionSave}
                placeholder="Add a description..."
                rows={4}
                className={cn(
                  'w-full px-2 py-1.5 text-sm resize-none',
                  'bg-muted border border-border rounded',
                  'focus:outline-none focus:ring-1 focus:ring-ring',
                  'placeholder:text-muted-foreground/60'
                )}
              />
            </div>

            {/* Timestamps */}
            <div className="pt-2 border-t border-border space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Created</span>
                <span>{formatDate(task.createdAt)}</span>
              </div>
              {task.updatedAt && (
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Updated</span>
                  <span>{formatDate(task.updatedAt)}</span>
                </div>
              )}
              {task.completedAt && (
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Completed</span>
                  <span>{formatDate(task.completedAt)}</span>
                </div>
              )}
            </div>
          </div>
        </ScrollArea>

        {/* Actions */}
        <div className="p-4 border-t border-border space-y-2">
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start"
            onClick={handleArchive}
          >
            <Archive size={14} className="mr-2" />
            Archive
          </Button>
          <Button
            variant="destructive"
            size="sm"
            className="w-full justify-start"
            onClick={() => setShowDeleteConfirm(true)}
          >
            <Trash2 size={14} className="mr-2" />
            Delete
          </Button>
        </div>
      </div>

      {/* Delete confirmation */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Task?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete &quot;{task.title}&quot;? This action
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
