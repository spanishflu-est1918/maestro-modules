import { useState, useEffect, useCallback, useMemo, memo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Star, Check, Trash2, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  useWorkspaceTasksStore,
  workspaceTasksActions,
  type WorkspaceTask,
} from '@/stores/workspace-tasks.store';
import { useSpacesStore } from '@/stores/spaces.store';
import { appActions } from '@/stores/workspace.store';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

export function FavouritesOverlay() {
  const [isOpen, setIsOpen] = useState(false);
  const { tasks } = useWorkspaceTasksStore();
  const { spaces } = useSpacesStore();

  // Listen for toggle event from module
  useEffect(() => {
    let mounted = true;
    const handleToggle = () => {
      if (mounted) setIsOpen((prev) => !prev);
    };
    window.addEventListener('favourites:toggle', handleToggle);
    return () => {
      mounted = false;
      window.removeEventListener('favourites:toggle', handleToggle);
    };
  }, []);

  // Get favourited tasks grouped by space
  const { favouritedTasks, groupedBySpace } = useMemo(() => {
    const favourited = tasks
      .filter((t) => t.isFavourited && !t.archivedAt)
      .sort((a, b) => {
        const aTime = a.favouritedAt ? new Date(a.favouritedAt).getTime() : 0;
        const bTime = b.favouritedAt ? new Date(b.favouritedAt).getTime() : 0;
        return bTime - aTime;
      });

    // Group by space
    const grouped = new Map<string, { space: (typeof spaces)[0] | null; tasks: WorkspaceTask[] }>();
    for (const task of favourited) {
      const existing = grouped.get(task.spaceId);
      const space = spaces.find((s) => s.id === task.spaceId) || null;
      if (existing) {
        existing.tasks.push(task);
      } else {
        grouped.set(task.spaceId, { space, tasks: [task] });
      }
    }

    return { favouritedTasks: favourited, groupedBySpace: grouped };
  }, [tasks, spaces]);

  const handleGoToSpace = useCallback(
    (spaceId: string) => {
      appActions.setActiveSpace(spaceId);
      setIsOpen(false);
    },
    []
  );

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="max-w-md max-h-[70vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-border/50 flex-shrink-0">
          <div className="flex items-center gap-2">
            <Star className="w-5 h-5 text-amber-400 fill-amber-400" />
            <DialogTitle>Favourites</DialogTitle>
          </div>
          <DialogDescription>
            {favouritedTasks.length === 0
              ? 'No favourited tasks yet'
              : `${favouritedTasks.length} task${favouritedTasks.length !== 1 ? 's' : ''} across ${groupedBySpace.size} space${groupedBySpace.size !== 1 ? 's' : ''}`}
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 min-h-0">
          {favouritedTasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
              <Star className="w-12 h-12 text-muted-foreground/30 mb-4" />
              <p className="text-sm text-muted-foreground">
                Star tasks to see them here across all your workspaces.
              </p>
              <p className="text-xs text-muted-foreground/70 mt-2">
                Click the star icon on any task to add it to favourites.
              </p>
            </div>
          ) : (
            <div className="p-4 space-y-4">
              {Array.from(groupedBySpace.entries()).map(
                ([spaceId, { space, tasks: spaceTasks }]) => (
                  <SpaceTaskGroup
                    key={spaceId}
                    spaceId={spaceId}
                    space={space}
                    tasks={spaceTasks}
                    onGoToSpace={handleGoToSpace}
                  />
                )
              )}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

interface SpaceTaskGroupProps {
  spaceId: string;
  space: { id: string; name: string; icon?: string; primaryColor?: string } | null;
  tasks: WorkspaceTask[];
  onGoToSpace: (spaceId: string) => void;
}

const SpaceTaskGroup = memo(function SpaceTaskGroup({
  spaceId,
  space,
  tasks,
  onGoToSpace,
}: SpaceTaskGroupProps) {
  return (
    <div className="space-y-2">
      {/* Space Header */}
      <TooltipProvider delayDuration={300}>
        <div className="flex items-center gap-2 px-1">
          <span className="text-sm">{space?.icon || '📁'}</span>
          <span
            className="text-xs font-medium text-foreground truncate flex-1"
            style={{ color: space?.primaryColor }}
          >
            {space?.name || 'Unknown Space'}
          </span>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => onGoToSpace(spaceId)}
                className={cn(
                  'p-1 rounded-md',
                  'text-muted-foreground hover:text-foreground',
                  'hover:bg-accent/50',
                  'transition-colors'
                )}
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="left">
              <p className="text-xs">Go to space</p>
            </TooltipContent>
          </Tooltip>
        </div>
      </TooltipProvider>

      {/* Tasks */}
      <div className="space-y-1">
        <AnimatePresence initial={false}>
          {tasks.map((task) => (
            <FavouriteTaskItem key={task.id} task={task} />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
});

interface FavouriteTaskItemProps {
  task: WorkspaceTask;
}

const FavouriteTaskItem = memo(function FavouriteTaskItem({ task }: FavouriteTaskItemProps) {
  const handleToggle = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      workspaceTasksActions.toggleTask(task.id);
    },
    [task.id]
  );

  const handleUnfavourite = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      workspaceTasksActions.unfavouriteTask(task.id);
    },
    [task.id]
  );

  const handleArchive = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      workspaceTasksActions.archiveTask(task.id);
    },
    [task.id]
  );

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 10, height: 0 }}
      transition={{ duration: 0.2 }}
      className={cn(
        'group flex items-start gap-2 px-2 py-1.5 rounded-md',
        'bg-accent/30 hover:bg-accent/50',
        'transition-colors'
      )}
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

      {/* Content */}
      <span
        className={cn(
          'flex-1 text-xs leading-relaxed break-words',
          task.completed ? 'line-through text-muted-foreground' : 'text-foreground'
        )}
      >
        {task.content}
      </span>

      {/* Actions */}
      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
        <TooltipProvider delayDuration={300}>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={handleUnfavourite}
                className={cn(
                  'p-1 rounded-md',
                  'text-amber-400 hover:text-amber-500',
                  'hover:bg-amber-400/10',
                  'transition-colors'
                )}
              >
                <Star className="w-3 h-3 fill-current" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="left">
              <p className="text-xs">Remove from favourites</p>
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={handleArchive}
                className={cn(
                  'p-1 rounded-md',
                  'text-muted-foreground hover:text-destructive',
                  'hover:bg-destructive/10',
                  'transition-colors'
                )}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="left">
              <p className="text-xs">Archive task</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </motion.div>
  );
});
