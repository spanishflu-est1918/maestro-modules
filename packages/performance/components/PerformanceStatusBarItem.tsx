import { Cpu, HardDrive } from 'lucide-react';
import { usePerformanceStore, formatCpu } from '@/stores/performance.store';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export function PerformanceStatusBarItem() {
  const { system } = usePerformanceStore();

  // Don't render if no connection or no metrics
  if (!system.isConnected || system.memoryMB <= 0) {
    return null;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex items-center gap-2 px-2 text-[10px] font-mono text-muted-foreground">
          <span className="flex items-center gap-1">
            <Cpu className="w-3 h-3" />
            {formatCpu(system.cpuPercent)}
          </span>
          <span className="flex items-center gap-1">
            <HardDrive className="w-3 h-3" />
            {system.memoryMB.toFixed(0)} MB
          </span>
        </div>
      </TooltipTrigger>
      <TooltipContent side="top">
        <div className="text-xs space-y-1">
          <p>App CPU: {formatCpu(system.cpuPercent)}</p>
          <p>App Memory: {system.memoryMB.toFixed(1)} MB ({system.memoryPercent.toFixed(1)}%)</p>
          <p>Active Views: {system.viewCount}</p>
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
