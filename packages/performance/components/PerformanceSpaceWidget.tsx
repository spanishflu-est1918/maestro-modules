import { Cpu, HardDrive } from 'lucide-react';
import { useSpaceTabsPerformance } from '@/hooks/usePerformance';
import { formatMemory, formatCpu } from '@/stores/performance.store';
import type { SpaceWidgetProps } from '@/lib/maestro-sdk/types';

export function PerformanceSpaceWidget({ spaceId }: SpaceWidgetProps) {
  const { totalMemoryKB, avgCpuPercent } = useSpaceTabsPerformance(spaceId);

  // Don't render if no metrics
  if (totalMemoryKB <= 0) {
    return null;
  }

  return (
    <div className="flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
      <span className="flex items-center gap-1">
        <Cpu className="w-3 h-3" />
        {formatCpu(avgCpuPercent)}
      </span>
      <span className="flex items-center gap-1">
        <HardDrive className="w-3 h-3" />
        {formatMemory(totalMemoryKB)}
      </span>
    </div>
  );
}
