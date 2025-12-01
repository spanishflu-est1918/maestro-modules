/**
 * Workflow Launch Button
 * 
 * A self-contained button that appears in SpaceCard tab row.
 * Shows a popover with workflow execution status when running.
 */

import React, { useState, useEffect } from 'react';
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
import { useSpacesStore } from '@/stores/spaces.store';
import { useWorkflowExecution } from './hooks/useWorkflowExecution';
import { WorkflowDrawer } from './WorkflowDrawer';

interface WorkflowLaunchButtonProps {
  spaceId: string;
}

export function WorkflowLaunchButton({ spaceId }: WorkflowLaunchButtonProps) {
  const spacesStore = useSpacesStore();
  const space = spacesStore.spaces.find(s => s.id === spaceId);
  const workflow = space?.workflow ?? [];
  
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  
  const {
    state,
    start,
    continue: continueWorkflow,
    cancel,
  } = useWorkflowExecution({
    spaceId,
    repoPath: space?.connectedRepo?.path,
  });

  // Auto-open popover when workflow starts running
  useEffect(() => {
    if (state.status === 'running' || state.status === 'paused') {
      setPopoverOpen(true);
    }
  }, [state.status]);

  // Listen for external start events (command palette, etc)
  useEffect(() => {
    const handleStart = (e: CustomEvent<{ spaceId: string }>) => {
      if (e.detail.spaceId === spaceId && workflow.length > 0) {
        start(workflow);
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

  const handleButtonClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (state.status === 'idle' && workflow.length > 0) {
      start(workflow);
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

  // No workflow configured - show setup button
  if (workflow.length === 0) {
    return (
      <>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={handleConfigure}
              className="flex items-center justify-center w-[52px] h-[52px] rounded-xl bg-white/6 hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors"
            >
              <Settings2 className="w-5 h-5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            <p className="text-xs">Setup workflow</p>
          </TooltipContent>
        </Tooltip>
        
        <WorkflowDrawer
          spaceId={spaceId}
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
        />
      </>
    );
  }

  // Get button appearance based on state
  const getButtonStyle = () => {
    switch (state.status) {
      case 'running':
        return 'bg-amber-500/20 text-amber-400';
      case 'paused':
        return 'bg-sky-500/20 text-sky-400';
      case 'error':
        return 'bg-rose-500/20 text-rose-400';
      case 'complete':
        return 'bg-emerald-500/20 text-emerald-400';
      default:
        return 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 hover:text-emerald-300';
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
      <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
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
          <div className="p-3 border-b border-zinc-700">
            <h4 className="text-sm font-medium text-zinc-100">Workflow</h4>
            <p className="text-xs text-zinc-400 mt-0.5">
              {state.status === 'idle' && 'Ready to start'}
              {state.status === 'running' && 'Running...'}
              {state.status === 'paused' && 'Waiting for you'}
              {state.status === 'error' && 'Failed'}
              {state.status === 'complete' && 'Completed successfully'}
            </p>
          </div>

          {/* Steps list */}
          <div className="p-2 max-h-[200px] overflow-y-auto">
            {workflow.map((step) => {
              const isCompleted = state.status !== 'idle' && 
                (state.status === 'complete' || 
                 (state.status !== 'idle' && 'completed' in state && state.completed.includes(step.id)));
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
                onClick={() => start(workflow)}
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
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-400 bg-sky-500/20 hover:bg-sky-500/30 rounded transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
                Continue
              </button>
            )}
            
            {state.status === 'error' && (
              <button
                onClick={() => start(workflow)}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-400 bg-rose-500/20 hover:bg-rose-500/30 rounded transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </button>
            )}
            
            {state.status === 'complete' && (
              <button
                onClick={() => start(workflow)}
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

