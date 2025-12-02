/**
 * Agent Session Overlay
 *
 * Displays overlay when agent session has terminated
 * (completed, stopped, or error).
 */

import { AlertCircle, CheckCircle2, Square, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { AgentStatus } from './AgentTabHeader';

interface AgentSessionOverlayProps {
  status: AgentStatus;
  errorMessage: string | null;
  onReset: () => void;
}

export function AgentSessionOverlay({ status, errorMessage, onReset }: AgentSessionOverlayProps) {
  return (
    <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
      <div className={cn(
        'flex flex-col items-center gap-4 p-6 rounded-lg',
        status === 'error' ? 'bg-red-950/50 border border-red-500/30' :
        status === 'completed' ? 'bg-green-950/50 border border-green-500/30' :
        'bg-gray-900/50 border border-gray-500/30'
      )}>
        {status === 'error' && (
          <>
            <AlertCircle className="w-10 h-10 text-red-400" />
            <div className="text-center">
              <p className="font-medium text-red-400">Agent Error</p>
              {errorMessage && (
                <p className="text-sm text-red-400/70 mt-1 max-w-xs">{errorMessage}</p>
              )}
            </div>
          </>
        )}
        {status === 'completed' && (
          <>
            <CheckCircle2 className="w-10 h-10 text-green-400" />
            <div className="text-center">
              <p className="font-medium text-green-400">Session Complete</p>
              <p className="text-sm text-green-400/70 mt-1">Agent finished successfully</p>
            </div>
          </>
        )}
        {status === 'stopped' && (
          <>
            <Square className="w-10 h-10 text-gray-400" />
            <div className="text-center">
              <p className="font-medium text-gray-400">Session Stopped</p>
              <p className="text-sm text-gray-400/70 mt-1">Agent was stopped by user</p>
            </div>
          </>
        )}
        <Button
          size="sm"
          variant="outline"
          onClick={onReset}
          className="mt-2 gap-2"
        >
          <RotateCcw className="w-4 h-4" />
          Start New Session
        </Button>
      </div>
    </div>
  );
}

