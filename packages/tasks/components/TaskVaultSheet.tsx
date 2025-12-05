/**
 * Task Vault Sheet Component
 *
 * A slide-in sheet for viewing and editing task details.
 * Follows the vault pattern used throughout the app.
 */

import { useState, useCallback } from 'react';
import { Archive, Trash2, Plus, Star, StarOff, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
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

interface TaskVaultSheetProps {
  taskId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TaskVaultSheet({ taskId, open, onOpenChange }: TaskVaultSheetProps) {
  const {
    task,
    updateTask,
    setStatus,
    setPriority,
    addLabel,
    removeLabel,
    archiveTask,
    deleteTask,
    toggleFavourite,
  } = useTaskDetail(taskId || '');

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [editingDescription, setEditingDescription] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [showLabelInput, setShowLabelInput] = useState(false);

  const handleTitleEdit = useCallback(() => {
    if (task) {
      setTitleDraft(task.title);
      setEditingTitle(true);
    }
  }, [task]);

  const handleTitleSave = useCallback(() => {
    if (titleDraft.trim() && task && titleDraft.trim() !== task.title) {
      updateTask({ title: titleDraft.trim() });
    }
    setEditingTitle(false);
  }, [titleDraft, task, updateTask]);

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

  const handleDescriptionFocus = useCallback(() => {
    if (task) {
      setDescriptionDraft(task.description || '');
      setEditingDescription(true);
    }
  }, [task]);

  const handleDescriptionSave = useCallback(() => {
    if (task) {
      const newDesc = descriptionDraft.trim() || undefined;
      if (newDesc !== task.description) {
        updateTask({ description: newDesc });
      }
    }
    setEditingDescription(false);
  }, [descriptionDraft, task, updateTask]);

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
    onOpenChange(false);
  }, [archiveTask, onOpenChange]);

  const handleDelete = useCallback(() => {
    deleteTask();
    onOpenChange(false);
    setShowDeleteConfirm(false);
  }, [deleteTask, onOpenChange]);

  const formatDate = (date: Date | undefined) => {
    if (!date) return 'N/A';
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  if (!task || !taskId) {
    return null;
  }

  const priorityConfig = PRIORITY_CONFIG[task.priority];

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="flex flex-col p-0 sm:max-w-md">
          {/* Header */}
          <SheetHeader className="px-5 pt-5 pb-4 border-b border-border/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {priorityConfig.emoji && (
                  <span className="text-base">{priorityConfig.emoji}</span>
                )}
                <SheetTitle className="text-base font-medium">Task Details</SheetTitle>
              </div>
              <button
                onClick={() => toggleFavourite()}
                className={cn(
                  'p-1.5 rounded-md transition-colors',
                  task.isFavourited
                    ? 'text-yellow-500 hover:text-yellow-600'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {task.isFavourited ? <Star className="w-4 h-4 fill-current" /> : <StarOff className="w-4 h-4" />}
              </button>
            </div>
          </SheetHeader>

          {/* Content */}
          <ScrollArea className="flex-1">
            <div className="p-5 space-y-5">
              {/* Title */}
              <div>
                {editingTitle ? (
                  <input
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    onKeyDown={handleTitleKeyDown}
                    onBlur={handleTitleSave}
                    autoFocus
                    className={cn(
                      'w-full px-0 py-1 text-lg font-medium',
                      'bg-transparent border-0 border-b-2 border-primary',
                      'focus:outline-none'
                    )}
                  />
                ) : (
                  <h2
                    onClick={handleTitleEdit}
                    className={cn(
                      'text-lg font-medium cursor-pointer',
                      'hover:text-primary transition-colors',
                      task.status === 'done' && 'line-through text-muted-foreground'
                    )}
                  >
                    {task.title}
                  </h2>
                )}
              </div>

              {/* Status & Priority row */}
              <div className="flex gap-3">
                <div className="flex-1">
                  <label className="text-xs text-muted-foreground mb-1.5 block uppercase tracking-wider">
                    Status
                  </label>
                  <Select value={task.status} onValueChange={setStatus}>
                    <SelectTrigger className="h-9 text-sm">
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

                <div className="flex-1">
                  <label className="text-xs text-muted-foreground mb-1.5 block uppercase tracking-wider">
                    Priority
                  </label>
                  <Select value={task.priority} onValueChange={setPriority}>
                    <SelectTrigger className="h-9 text-sm">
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
              </div>

              {/* Labels */}
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block uppercase tracking-wider">
                  Labels
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {task.labels.map((label) => (
                    <span
                      key={label}
                      className="group text-xs px-2 py-1 bg-accent/50 rounded-md text-foreground/80 flex items-center gap-1"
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
                        if (!newLabel.trim()) setShowLabelInput(false);
                      }}
                      autoFocus
                      placeholder="Label..."
                      className={cn(
                        'text-xs px-2 py-1 w-20',
                        'bg-accent/30 border border-border rounded-md',
                        'focus:outline-none focus:ring-1 focus:ring-ring'
                      )}
                    />
                  ) : (
                    <button
                      onClick={() => setShowLabelInput(true)}
                      className="text-xs px-2 py-1 border border-dashed border-border/60 rounded-md text-muted-foreground hover:text-foreground hover:border-border transition-colors flex items-center gap-1"
                    >
                      <Plus size={10} />
                      Add
                    </button>
                  )}
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block uppercase tracking-wider">
                  Notes
                </label>
                <textarea
                  value={editingDescription ? descriptionDraft : (task.description || '')}
                  onChange={(e) => setDescriptionDraft(e.target.value)}
                  onFocus={handleDescriptionFocus}
                  onBlur={handleDescriptionSave}
                  placeholder="Add notes..."
                  rows={4}
                  className={cn(
                    'w-full px-3 py-2 text-sm resize-none',
                    'bg-accent/30 border border-border/50 rounded-lg',
                    'focus:outline-none focus:ring-1 focus:ring-ring focus:border-border',
                    'placeholder:text-muted-foreground/50'
                  )}
                />
              </div>

              {/* Timestamps */}
              <div className="pt-3 border-t border-border/50 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Created</span>
                  <span className="text-foreground/70">{formatDate(task.createdAt)}</span>
                </div>
                {task.updatedAt && (
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Updated</span>
                    <span className="text-foreground/70">{formatDate(task.updatedAt)}</span>
                  </div>
                )}
                {task.completedAt && (
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Completed</span>
                    <span className="text-foreground/70">{formatDate(task.completedAt)}</span>
                  </div>
                )}
              </div>
            </div>
          </ScrollArea>

          {/* Actions footer */}
          <div className="p-4 border-t border-border/50 flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={handleArchive}
            >
              <Archive size={14} className="mr-2" />
              Archive
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setShowDeleteConfirm(true)}
            >
              <Trash2 size={14} />
            </Button>
          </div>
        </SheetContent>
      </Sheet>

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
