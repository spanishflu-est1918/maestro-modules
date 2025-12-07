/**
 * Quick Capture Overlay
 *
 * A minimal, focused modal for rapidly capturing tasks across spaces.
 * - Inline space selector to the left of task input
 * - Press Enter to add task and continue capturing
 * - Press Escape to close
 */

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, ChevronDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSpacesStore, getSpacesStore } from '@/stores/spaces.store';
import { getServiceRegistry } from '@/lib/maestro-sdk';
import type { TasksService } from '@/modules/tasks/types';
import type { Space } from '@/types';

// eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- Safe: App waits for modules to load
const getTasksService = () => getServiceRegistry().tryGet<TasksService>('tasks')!;

export function QuickCaptureOverlay() {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>(null);
  const [taskContent, setTaskContent] = useState('');
  const [isSpaceDropdownOpen, setIsSpaceDropdownOpen] = useState(false);
  const [recentlyAdded, setRecentlyAdded] = useState<string[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Get all non-archived spaces
  const { spaces: spacesRecord } = useSpacesStore();
  const spaces = useMemo(() => {
    return Object.values(spacesRecord)
      .filter((s) => !s.archived)
      .sort((a, b) => b.lastActiveAt - a.lastActiveAt);
  }, [spacesRecord]);

  const selectedSpace = selectedSpaceId ? spacesRecord[selectedSpaceId] : null;

  // Listen for open event and set default space
  useEffect(() => {
    const handleOpen = () => {
      setIsOpen(true);
      setRecentlyAdded([]);
      // Set default space to most recently active
      if (spaces.length > 0) {
        setSelectedSpaceId(spaces[0].id);
      }
      // Focus input after animation
      setTimeout(() => inputRef.current?.focus(), 50);
    };

    window.addEventListener('quick-capture:open', handleOpen);
    return () => window.removeEventListener('quick-capture:open', handleOpen);
  }, [spaces]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsSpaceDropdownOpen(false);
      }
    };

    if (isSpaceDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isSpaceDropdownOpen]);

  const handleClose = useCallback(() => {
    setIsOpen(false);
    setTaskContent('');
    setIsSpaceDropdownOpen(false);
    setRecentlyAdded([]);
  }, []);

  const handleAddTask = useCallback(() => {
    if (!taskContent.trim() || !selectedSpaceId) return;

    const task = getTasksService().actions.addTask(selectedSpaceId, taskContent.trim());
    setRecentlyAdded((prev) => [task.id, ...prev].slice(0, 5));
    setTaskContent('');
    inputRef.current?.focus();
  }, [taskContent, selectedSpaceId]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleAddTask();
      } else if (e.key === 'Escape') {
        if (isSpaceDropdownOpen) {
          setIsSpaceDropdownOpen(false);
        } else {
          handleClose();
        }
      }
    },
    [handleAddTask, handleClose, isSpaceDropdownOpen]
  );

  const handleSelectSpace = useCallback((spaceId: string) => {
    setSelectedSpaceId(spaceId);
    setIsSpaceDropdownOpen(false);
    inputRef.current?.focus();
  }, []);

  // Get space display with hierarchy path
  const getSpacePath = useCallback((space: Space): string => {
    const parts: string[] = [space.name];
    let current = space;
    const store = getSpacesStore();

    while (current.parentId) {
      const parent = store.spaces[current.parentId];
      if (parent) {
        parts.unshift(parent.name);
        current = parent;
      } else {
        break;
      }
    }

    return parts.length > 1 ? parts.join(' / ') : space.name;
  }, []);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 bg-black/50 z-50"
            onClick={handleClose}
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -20 }}
            transition={{ duration: 0.15 }}
            className="fixed top-[20%] left-1/2 -translate-x-1/2 z-50 w-full max-w-xl"
          >
            <div className="bg-card border border-border rounded-xl shadow-2xl overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
                <h2 className="text-sm font-medium text-foreground">Quick Capture</h2>
                <button
                  onClick={handleClose}
                  className="p-1 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Content */}
              <div className="p-4 space-y-3">
                {/* Inline: Space Selector + Task Input */}
                <div className="flex gap-2 items-stretch">
                  {/* Space Selector (compact) */}
                  <div className="relative flex-shrink-0" ref={dropdownRef}>
                    <button
                      onClick={() => setIsSpaceDropdownOpen(!isSpaceDropdownOpen)}
                      className={cn(
                        'h-full flex items-center gap-2 px-3 py-2 rounded-lg',
                        'bg-muted/50 border border-border hover:bg-muted transition-colors',
                        'text-left text-sm min-w-[140px] max-w-[180px]'
                      )}
                    >
                      {selectedSpace && (
                        <div
                          className="w-3 h-3 rounded-full flex-shrink-0"
                          style={{ backgroundColor: selectedSpace.color }}
                        />
                      )}
                      <span className="flex-1 truncate text-foreground text-xs">
                        {selectedSpace?.name || 'Select...'}
                      </span>
                      <ChevronDown
                        className={cn(
                          'w-3 h-3 text-muted-foreground transition-transform flex-shrink-0',
                          isSpaceDropdownOpen && 'rotate-180'
                        )}
                      />
                    </button>

                    {/* Dropdown */}
                    <AnimatePresence>
                      {isSpaceDropdownOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.1 }}
                          className={cn(
                            'absolute top-full left-0 mt-1 z-10 min-w-[220px]',
                            'bg-popover border border-border rounded-lg shadow-lg',
                            'max-h-60 overflow-y-auto'
                          )}
                        >
                          {spaces.map((space) => (
                            <button
                              key={space.id}
                              onClick={() => handleSelectSpace(space.id)}
                              className={cn(
                                'w-full flex items-center gap-2 px-3 py-2 text-sm text-left',
                                'hover:bg-muted transition-colors',
                                space.id === selectedSpaceId && 'bg-muted'
                              )}
                            >
                              <div
                                className="w-3 h-3 rounded-full flex-shrink-0"
                                style={{ backgroundColor: space.color }}
                              />
                              <span className="flex-1 truncate">{getSpacePath(space)}</span>
                              {space.id === selectedSpaceId && (
                                <Check className="w-4 h-4 text-primary flex-shrink-0" />
                              )}
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Task Input */}
                  <input
                    ref={inputRef}
                    type="text"
                    value={taskContent}
                    onChange={(e) => setTaskContent(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="What needs to be done?"
                    className={cn(
                      'flex-1 px-3 py-2 rounded-lg text-sm',
                      'bg-background border-2',
                      'placeholder:text-muted-foreground text-foreground',
                      'focus:outline-none transition-colors',
                      !selectedSpace && 'border-border'
                    )}
                    style={
                      selectedSpace
                        ? {
                            borderColor: `${selectedSpace.color}40`,
                            boxShadow: `0 0 0 2px ${selectedSpace.color}20`,
                          }
                        : undefined
                    }
                    autoFocus
                  />
                </div>

                {/* Recently Added */}
                <AnimatePresence>
                  {recentlyAdded.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="space-y-1 pt-2 border-t border-border"
                    >
                      <p className="text-xs text-muted-foreground">Just added:</p>
                      {recentlyAdded.map((taskId, index) => (
                        <RecentTask key={taskId} taskId={taskId} index={index} />
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Footer hint */}
              <div className="px-4 py-2 border-t border-border bg-muted/20">
                <p className="text-xs text-muted-foreground text-center">
                  Press <kbd className="px-1.5 py-0.5 bg-muted rounded text-foreground">Enter</kbd> to add,{' '}
                  <kbd className="px-1.5 py-0.5 bg-muted rounded text-foreground">Esc</kbd> to close
                </p>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

/**
 * Shows a recently added task with fade-in animation
 */
function RecentTask({ taskId, index }: { taskId: string; index: number }) {
  const { spaces } = useSpacesStore();

  // Get task from store (one-time read via useMemo)
  const task = useMemo(() => {
    const store = getTasksService().getStore();
    const found = store.tasks.find((t: { id: string }) => t.id === taskId);
    return found ? { title: found.title, spaceId: found.spaceId } : null;
  }, [taskId]);

  if (!task) return null;

  const space = spaces[task.spaceId];

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1 - index * 0.15, x: 0 }}
      transition={{ delay: 0.05 }}
      className="flex items-center gap-2 text-xs text-muted-foreground"
    >
      <Check className="w-3 h-3 text-green-500" />
      {space && (
        <span
          className="px-1.5 py-0.5 rounded text-[10px] flex-shrink-0"
          style={{ backgroundColor: `${space.color}20`, color: space.color }}
        >
          {space.name}
        </span>
      )}
      <span className="truncate">{task.title}</span>
    </motion.div>
  );
}
