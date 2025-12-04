import { useMemo } from 'react';
import { Star } from 'lucide-react';
import { useTasksStore, tasksSelectors } from '@/modules/tasks';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export function FavouritesStatusBarItem() {
  const store = useTasksStore();

  const favouritedCount = useMemo(
    () => tasksSelectors.getFavouritedCount(),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- store.tasks triggers reactivity
    [store.tasks]
  );

  const handleClick = () => {
    window.dispatchEvent(new CustomEvent('favourites:toggle'));
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          onClick={handleClick}
          className={cn(
            'relative p-1.5 rounded-md transition-colors',
            'text-muted-foreground hover:text-foreground hover:bg-accent'
          )}
        >
          <Star className={cn('w-4 h-4', favouritedCount > 0 && 'fill-current')} />
          {favouritedCount > 0 && (
            <span className="absolute -top-1 -right-1 flex items-center justify-center w-4 h-4 text-[10px] font-medium bg-primary text-primary-foreground rounded-full">
              {favouritedCount > 99 ? '99+' : favouritedCount}
            </span>
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        <p className="text-xs">Favourites (⌘⇧F)</p>
      </TooltipContent>
    </Tooltip>
  );
}
