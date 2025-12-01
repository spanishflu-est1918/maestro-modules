import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useCopilotStore, copilotActions } from '../lib/copilot.store';
import { CopilotChat } from './CopilotChat';
import { CopilotSetupDrawer } from './CopilotSetupDrawer';
import { HistoryDrawer } from './HistoryDrawer';
import { CopilotSettingsModal } from './CopilotSettingsModal';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ChevronRight, History, Settings } from 'lucide-react';

export function CopilotSidebar() {
  const { isOpen, isConfigured, provider } = useCopilotStore();
  const [showHistory, setShowHistory] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSetup, setShowSetup] = useState(!isConfigured);

  const handleSetupComplete = () => {
    setShowSetup(false);
  };

  const providerLabel = provider === 'claude-code' ? 'Claude Code' : 'OpenRouter';

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => copilotActions.toggleSidebar()}
            className="fixed inset-0 bg-transparent z-40"
          />

          {/* Sidebar - Cursor Style: Floating card look on right edge */}
          <motion.div
            initial={{ x: 420, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 420, opacity: 0 }}
            transition={{ type: 'spring', damping: 30, stiffness: 350 }}
            className={cn(
              'fixed right-4 top-4 bottom-4 w-[400px] z-50',
              'bg-background/95 backdrop-blur-xl',
              'border border-border/50 shadow-2xl rounded-xl',
              'flex flex-col overflow-hidden'
            )}
          >
            {showSetup ? (
              <CopilotSetupDrawer onComplete={handleSetupComplete} />
            ) : (
              <>
                {/* Header */}
                <div className="h-12 border-b border-border/40 flex items-center justify-between px-3 bg-muted/30">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 hover:bg-background/50"
                      onClick={() => copilotActions.toggleSidebar()}
                    >
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    </Button>
                    <span className="text-sm font-medium text-foreground/80">Copilot</span>
                    <span className="text-xs text-muted-foreground px-1.5 py-0.5 rounded bg-muted/50">
                      {providerLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn(
                        'h-8 w-8 hover:bg-background/50',
                        showHistory && 'bg-background/80 text-foreground shadow-sm'
                      )}
                      onClick={() => setShowHistory(!showHistory)}
                    >
                      <History className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 hover:bg-background/50"
                      onClick={() => setShowSettings(true)}
                    >
                      <Settings className="w-4 h-4" />
                    </Button>
                  </div>
                </div>

                {/* Main Content */}
                <div className="flex-1 relative overflow-hidden flex flex-col">
                  <CopilotChat />

                  {/* History Drawer Overlay */}
                  <HistoryDrawer open={showHistory} onClose={() => setShowHistory(false)} />

                  {/* Settings Modal */}
                  <CopilotSettingsModal open={showSettings} onOpenChange={setShowSettings} />
                </div>
              </>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
