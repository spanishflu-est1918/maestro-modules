/**
 * Orchestrator Widget
 * 
 * SpaceWidget that shows in SpaceCard footer with:
 * - Play button to start workflow
 * - Progress indicator while running
 * - Continue button when paused for interaction
 * - Error state with retry option
 */

import React, { useState, useEffect } from 'react';
import { Play, Square, RotateCcw, ChevronRight, AlertCircle, CheckCircle2, Settings2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SpaceWidgetProps } from '@/lib/maestro-sdk';
import { useSpacesStore } from '@/stores/spaces.store';
import { useWorkflowExecution } from './hooks/useWorkflowExecution';
import { WorkflowDrawer } from './WorkflowDrawer';

export function OrchestratorWidget({ spaceId }: SpaceWidgetProps) {
  const spacesStore = useSpacesStore();
  const space = spacesStore.spaces.find(s => s.id === spaceId);
  const workflow = space?.workflow ?? [];
  
  const [drawerOpen, setDrawerOpen] = useState(false);
  
  const {
    state,
    start,
    continue: continueWorkflow,
    cancel,
    isRunning,
    isPaused,
  } = useWorkflowExecution({
    spaceId,
    repoPath: space?.connectedRepo?.path,
  });

  // Listen for command palette events
  useEffect(() => {
    const handleStart = (e: CustomEvent<{ spaceId: string }>) => {
      if (e.detail.spaceId === spaceId && workflow.length > 0) {
        start(workflow);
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
  
  // Don't show if no workflow configured
  if (workflow.length === 0) {
    return (
      <button
        onClick={() => setDrawerOpen(true)}
        className="flex items-center gap-1.5 px-2 py-1 text-xs text-muted-foreground hover:text-foreground transition-colors rounded hover:bg-white/5"
      >
        <Settings2 className="w-3.5 h-3.5" />
        <span>Setup workflow</span>
      </button>
    );
  }
  
  const handleStart = () => {
    start(workflow);
  };
  
  // Render based on state
  const renderContent = () => {
    switch (state.status) {
      case 'idle':
        return (
          <div className="flex items-center gap-2">
            <button
              onClick={handleStart}
              className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors rounded hover:bg-emerald-500/10"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Start</span>
            </button>
            <button
              onClick={() => setDrawerOpen(true)}
              className="p-1 text-muted-foreground hover:text-foreground transition-colors rounded hover:bg-white/5"
            >
              <Settings2 className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      
      case 'running':
        const progress = state.completed.length / workflow.length;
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
              {workflow.map((step, i) => (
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
      
      case 'paused':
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
      
      case 'error':
        return (
          <div className="flex items-center gap-2">
            <button
              onClick={handleStart}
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
              onClick={handleStart}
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
    <>
      <div className="flex items-center justify-between">
        {renderContent()}
      </div>
      
      <WorkflowDrawer
        spaceId={spaceId}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
      />
    </>
  );
}

