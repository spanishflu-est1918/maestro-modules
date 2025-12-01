/**
 * CopilotPanel
 * 
 * The Copilot content that renders inside the main Sidebar.
 * This is registered as a sidebar panel by CopilotModule.
 */

import { useState } from 'react';
import { useCopilotStore } from '../lib/copilot.store';
import { CopilotChat } from './CopilotChat';
import { CopilotSetupDrawer } from './CopilotSetupDrawer';
import { HistoryDrawer } from './HistoryDrawer';
import { CopilotSettingsModal } from './CopilotSettingsModal';
import { Button } from '@/components/ui/button';
import { History, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SidebarPanelProps } from '@/lib/maestro-sdk/types';

export function CopilotPanel({ isActive }: SidebarPanelProps) {
  const { isConfigured } = useCopilotStore();
  const [showHistory, setShowHistory] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSetup, setShowSetup] = useState(!isConfigured);

  const handleSetupComplete = () => {
    setShowSetup(false);
  };

  return (
    <div className="h-full flex flex-col">
      {/* Secondary toolbar */}
      <div className="h-10 border-b border-border/30 flex items-center justify-end px-2 bg-muted/20 flex-shrink-0">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              'h-7 w-7 hover:bg-background/50',
              showHistory && 'bg-background/80 text-foreground shadow-sm'
            )}
            onClick={() => setShowHistory(!showHistory)}
          >
            <History className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 hover:bg-background/50"
            onClick={() => setShowSettings(true)}
          >
            <Settings className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 relative overflow-hidden">
        <CopilotChat />

        {/* History Drawer Overlay */}
        <HistoryDrawer open={showHistory} onClose={() => setShowHistory(false)} />

        {/* Settings Modal */}
        <CopilotSettingsModal open={showSettings} onOpenChange={setShowSettings} />

        {/* Setup Drawer - FamilyDrawer style */}
        <CopilotSetupDrawer 
          open={showSetup} 
          onOpenChange={setShowSetup}
          onComplete={handleSetupComplete} 
        />
      </div>
    </div>
  );
}

