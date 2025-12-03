/**
 * Workflow Launch Button
 * 
 * A self-contained button that appears in SpaceCard tab row.
 * Shows a popover with workflow execution status when running.
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Play,
  Square,
  RotateCcw,
  ChevronRight,
  AlertCircle,
  CheckCircle2,
  Settings2,
  Loader2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { WorkflowStep } from '@/types';
import { useSpacesStore } from '@/stores/spaces.store';
import { useWorkflowExecution } from './hooks/useWorkflowExecution';
import { WorkflowDrawer } from './WorkflowDrawer';

interface WorkflowLaunchButtonProps {
  spaceId: string;
}

export function WorkflowLaunchButton({ spaceId }: WorkflowLaunchButtonProps) {
  const spacesStore = useSpacesStore();
  const space = spacesStore.spaces[spaceId];
  // TODO: Fix workflow property - removed in v2
  // Fix: Stable reference for workflow array with explicit type to prevent effect re-runs
  // const workflow = useMemo(() => space?.workflow ?? [], [space?.workflow]);
  const workflow = useMemo<WorkflowStep[]>(() => [], []);
  
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  
  const {
    state,
    start,
    continue: continueWorkflow,
    cancel,
  } = useWorkflowExecution({
    spaceId,
    repoPath: space?.repo?.path,
  });

  // Auto-open popover when workflow needs attention
  useEffect(() => {
    if (state.status === 'running' || state.status === 'paused' || state.status === 'error') {
      // Use queueMicrotask to avoid synchronous state update during render
      queueMicrotask(() => setPopoverOpen(true));
    }
  }, [state.status]);

  // Keep popover open when paused (user needs to click Continue)
  const handlePopoverChange = (open: boolean) => {
    // Don't allow closing when paused - user must click Continue
    if (state.status === 'paused' && !open) {
      return;
    }
    setPopoverOpen(open);
  };

  // Listen for external start events (command palette, etc)
  useEffect(() => {
    const handleStart = (e: CustomEvent<{ spaceId: string }>) => {
      if (e.detail.spaceId === spaceId && workflow.length > 0) {
        void start(workflow);
        setPopoverOpen(true);
      }
    };
    
    const handleConfigure = (e: CustomEvent<{ spaceId: string }>) => {
      if (e.detail.spaceId === spaceId) {
        setDrawerOpen(true);
      }
    };
    
    window.addEventListener('orchestrator:start', handleStart as EventListener);
    window.addEventListener('orchestrator:configure', handleConfigure as EventListener);
    
    return () => {
      window.removeEventListener('orchestrator:start', handleStart as EventListener);
      window.removeEventListener('orchestrator:configure', handleConfigure as EventListener);
    };
  }, [spaceId, workflow, start]);

  // Don't render if no workflow configured
  if (workflow.length === 0) {
    return null;
  }

  const handleButtonClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (state.status === 'idle' && workflow.length > 0) {
      void start(workflow);
      setPopoverOpen(true);
    } else if (state.status !== 'idle') {
      setPopoverOpen(true);
    }
  };

  const handleConfigure = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPopoverOpen(false);
    setDrawerOpen(true);
  };

  // Get button appearance based on state
  // Green when running, grey when idle/complete
  const getButtonStyle = () => {
    switch (state.status) {
      case 'running':
        return 'bg-emerald-500/30 text-emerald-400 ring-2 ring-emerald-500/50';
      case 'paused':
        // Pulsing animation to draw attention
        return 'bg-sky-500/30 text-sky-400 ring-2 ring-sky-500/50 animate-pulse';
      case 'error':
        return 'bg-rose-500/20 text-rose-400';
      case 'complete':
        return 'bg-emerald-500/20 text-emerald-400 ring-2 ring-emerald-500/20';
      case 'idle':
      default:
        return 'bg-zinc-500/20 hover:bg-emerald-500/20 text-zinc-400 hover:text-emerald-400';
    }
  };

  const getButtonIcon = () => {
    switch (state.status) {
      case 'running':
        return <Loader2 className="w-5 h-5 animate-spin" />;
      case 'paused':
        return <ChevronRight className="w-5 h-5" />;
      case 'error':
        return <AlertCircle className="w-5 h-5" />;
      case 'complete':
        return <CheckCircle2 className="w-5 h-5" />;
      default:
        return <Play className="w-5 h-5 fill-current" />;
    }
  };

  const getTooltip = () => {
    switch (state.status) {
      case 'running':
        return 'Running...';
      case 'paused':
        return 'Waiting for input';
      case 'error':
        return 'Workflow failed';
      case 'complete':
        return 'Complete';
      default:
        return 'Start project';
    }
  };

  return (
    <>
      <Popover open={popoverOpen} onOpenChange={handlePopoverChange}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button
                onClick={handleButtonClick}
                className={cn(
                  'flex items-center justify-center w-[52px] h-[52px] rounded-xl transition-colors',
                  getButtonStyle()
                )}
              >
                {getButtonIcon()}
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            <p className="text-xs">{getTooltip()}</p>
          </TooltipContent>
        </Tooltip>

        <PopoverContent 
          side="bottom" 
          align="start"
          className="w-72 p-0 bg-zinc-900 border-zinc-700"
          onClick={(e) => e.stopPropagation()}
        >
          <div className={cn(
            "p-3 border-b border-zinc-700",
            state.status === 'paused' && "bg-sky-500/10"
          )}>
            <h4 className="text-sm font-medium text-zinc-100">Workflow</h4>
            <p className={cn(
              "text-xs mt-0.5",
              state.status === 'paused' ? "text-sky-400 font-medium" : "text-zinc-400"
            )}>
              {state.status === 'idle' && 'Ready to start'}
              {state.status === 'running' && 'Running...'}
              {state.status === 'paused' && '⏸ Click Continue when ready'}
              {state.status === 'error' && 'Failed'}
              {state.status === 'complete' && 'Completed successfully'}
            </p>
          </div>

          {/* Steps list */}
          <div className="p-2 max-h-[200px] overflow-y-auto">
            {workflow.map((step) => {
              const isCompleted = state.status !== 'idle' &&
                (state.status === 'complete' ||
                 ('completed' in state && state.completed.includes(step.id)));
              const isRunning = state.status === 'running' && state.currentSteps.includes(step.id);
              const isPaused = state.status === 'paused' && state.waitingFor === step.id;
              const isFailed = state.status === 'error' && state.failedStep === step.id;

              return (
                <div
                  key={step.id}
                  className={cn(
                    'flex items-center gap-2 px-2 py-1.5 rounded text-sm',
                    isCompleted && 'text-emerald-400',
                    isRunning && 'text-amber-400 bg-amber-500/10',
                    isPaused && 'text-sky-400 bg-sky-500/10',
                    isFailed && 'text-rose-400 bg-rose-500/10',
                    !isCompleted && !isRunning && !isPaused && !isFailed && 'text-zinc-500'
                  )}
                >
                  <div className={cn(
                    'w-2 h-2 rounded-full shrink-0',
                    isCompleted && 'bg-emerald-400',
                    isRunning && 'bg-amber-400 animate-pulse',
                    isPaused && 'bg-sky-400',
                    isFailed && 'bg-rose-400',
                    !isCompleted && !isRunning && !isPaused && !isFailed && 'bg-zinc-600'
                  )} />
                  <span className="truncate">{step.name}</span>
                  {isRunning && <Loader2 className="w-3 h-3 animate-spin ml-auto" />}
                </div>
              );
            })}
          </div>

          {/* Actions */}
          <div className="p-2 border-t border-zinc-700 flex items-center gap-2">
            {state.status === 'idle' && (
              <button
                onClick={() => void start(workflow)}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-400 bg-emerald-500/20 hover:bg-emerald-500/30 rounded transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Start
              </button>
            )}
            
            {state.status === 'running' && (
              <button
                onClick={cancel}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-400 bg-amber-500/20 hover:bg-amber-500/30 rounded transition-colors"
              >
                <Square className="w-3 h-3 fill-current" />
                Stop
              </button>
            )}
            
            {state.status === 'paused' && (
              <button
                onClick={continueWorkflow}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-sky-500 hover:bg-sky-600 rounded-lg transition-colors animate-pulse"
              >
                <ChevronRight className="w-4 h-4" />
                Continue Workflow
              </button>
            )}
            
            {state.status === 'error' && (
              <button
                onClick={() => void start(workflow)}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-400 bg-rose-500/20 hover:bg-rose-500/30 rounded transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </button>
            )}
            
            {state.status === 'complete' && (
              <button
                onClick={() => void start(workflow)}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-400 bg-emerald-500/20 hover:bg-emerald-500/30 rounded transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Run Again
              </button>
            )}

            <button
              onClick={handleConfigure}
              className="p-1.5 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-700 rounded transition-colors"
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>
        </PopoverContent>
      </Popover>

      <WorkflowDrawer
        spaceId={spaceId}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
      />
    </>
  );
}

