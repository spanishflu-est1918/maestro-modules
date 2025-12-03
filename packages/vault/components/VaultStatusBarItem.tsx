import { useMemo } from 'react';
import { Archive } from 'lucide-react';
import { useSpacesStore } from '@/stores/spaces.store';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export function VaultStatusBarItem() {
  const { spaces } = useSpacesStore();

  const archivedCount = useMemo(
    () => Object.values(spaces).filter((space) => space.archived === true).length,
    [spaces]
  );

  const handleClick = () => {
    window.dispatchEvent(new CustomEvent('vault:toggle'));
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          onClick={handleClick}
          className={cn(
            'relative p-1.5 rounded-md transition-colors',
            'text-muted-foreground hover:text-foreground hover:bg-accent',
            archivedCount > 0 && 'text-foreground'
          )}
        >
          <Archive className="w-4 h-4" />
          {archivedCount > 0 && (
            <span className="absolute -top-1 -right-1 flex items-center justify-center w-4 h-4 text-[10px] font-medium bg-primary text-primary-foreground rounded-full">
              {archivedCount}
            </span>
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        <p className="text-xs">Vault (⌘⇧V)</p>
      </TooltipContent>
    </Tooltip>
  );
}
