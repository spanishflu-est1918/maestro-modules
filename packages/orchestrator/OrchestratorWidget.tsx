/**
 * Orchestrator Widget
 * 
 * SpaceWidget that shows execution status in SpaceCard footer:
 * - Progress indicator while running (with stop button)
 * - Continue button when paused for interaction
 * - Error state with retry button
 * - Complete state
 * 
 * The play button is now in TabPreviewList (next to other launch buttons).
 * This widget only shows when workflow is actively running/paused/error/complete.
 */

import React, { useEffect, useMemo } from 'react';
import { Play, Square, RotateCcw, ChevronRight, AlertCircle, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SpaceWidgetProps } from '@/lib/maestro-sdk';
import type { WorkflowStep } from '@/types';
import { useSpacesStore } from '@/stores/spaces.store';
import { useWorkflowExecution } from './hooks/useWorkflowExecution';

export function OrchestratorWidget({ spaceId }: SpaceWidgetProps) {
  const spacesStore = useSpacesStore();
  const space = spacesStore.spaces[spaceId];
  // TODO: Fix workflow property - removed in v2
  // Fix: Stable reference for workflow array with explicit type
  // const workflow = useMemo(() => space?.workflow ?? [], [space?.workflow]);
  const workflow = useMemo<WorkflowStep[]>(() => [], []);
  
  const {
    state,
    start,
    continue: continueWorkflow,
    cancel,
  } = useWorkflowExecution({
    spaceId,
    repoPath: space?.repo?.path,
  });

  // Listen for start events (from TabPreviewList play button or command palette)
  useEffect(() => {
    const handleStart = (e: CustomEvent<{ spaceId: string }>) => {
      if (e.detail.spaceId === spaceId && workflow.length > 0) {
        void start(workflow);
      }
    };
    
    window.addEventListener('orchestrator:start', handleStart as EventListener);
    
    return () => {
      window.removeEventListener('orchestrator:start', handleStart as EventListener);
    };
  }, [spaceId, workflow, start]);
  
  const handleRestart = () => {
    void start(workflow);
  };
  
  // Only show when actively running, paused, error, or recently complete
  // Don't show in idle state (play button is in TabPreviewList)
  if (state.status === 'idle') {
    return null;
  }
  
  // Render based on state
  const renderContent = () => {
    switch (state.status) {
      case 'running':
        return (
          <div className="flex items-center gap-2">
            <button
              onClick={cancel}
              className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-amber-400 hover:text-amber-300 transition-colors rounded hover:bg-amber-500/10"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Stop</span>
            </button>
            <div className="flex items-center gap-1">
              {workflow.map((step) => (
                <div
                  key={step.id}
                  className={cn(
                    'w-1.5 h-1.5 rounded-full transition-colors',
                    state.completed.includes(step.id)
                      ? 'bg-emerald-400'
                      : state.currentSteps.includes(step.id)
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-white/20'
                  )}
                />
              ))}
            </div>
          </div>
        );
      
      case 'paused': {
        const pausedStep = workflow.find(s => s.id === state.waitingFor);
        return (
          <div className="flex items-center gap-2">
            <button
              onClick={continueWorkflow}
              className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors rounded hover:bg-sky-500/10"
            >
              <ChevronRight className="w-3.5 h-3.5" />
              <span>Continue</span>
            </button>
            <span className="text-xs text-muted-foreground truncate max-w-[100px]">
              {pausedStep?.name ?? 'Waiting...'}
            </span>
          </div>
        );
      }
      
      case 'error':
        return (
          <div className="flex items-center gap-2">
            <button
              onClick={handleRestart}
              className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-rose-400 hover:text-rose-300 transition-colors rounded hover:bg-rose-500/10"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
            <div className="flex items-center gap-1 text-rose-400">
              <AlertCircle className="w-3.5 h-3.5" />
              <span className="text-xs truncate max-w-[100px]">{state.message}</span>
            </div>
          </div>
        );
      
      case 'complete':
        return (
          <div className="flex items-center gap-2">
            <button
              onClick={handleRestart}
              className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors rounded hover:bg-emerald-500/10"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Restart</span>
            </button>
            <div className="flex items-center gap-1 text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span className="text-xs">Complete</span>
            </div>
          </div>
        );
      
      default:
        return null;
    }
  };
  
  return (
    <div className="flex items-center justify-between">
      {renderContent()}
    </div>
  );
}

