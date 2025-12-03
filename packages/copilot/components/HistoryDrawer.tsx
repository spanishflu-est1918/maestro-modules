import { motion, AnimatePresence } from 'framer-motion';
import { useCopilotStore, copilotActions } from '../lib/copilot.store';
import { formatDistanceToNow } from 'date-fns';
import { Trash2, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function HistoryDrawer({ open, onClose }: HistoryDrawerProps) {
  const { conversations, activeConversationId } = useCopilotStore();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="absolute inset-0 bg-background border-l z-10 flex flex-col"
        >
          <div className="p-4 border-b font-medium text-sm bg-muted/20">
            History
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {conversations.length === 0 ? (
              <div className="text-center text-muted-foreground text-sm py-8">
                No past conversations
              </div>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  className={cn(
                    "group flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-colors",
                    "hover:bg-accent",
                    activeConversationId === conv.id && "bg-accent"
                  )}
                  onClick={() => {
                    copilotActions.setActiveConversation(conv.id);
                    onClose();
                  }}
                >
                  <MessageSquare className="w-4 h-4 text-muted-foreground" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">
                      {conv.title || 'New Chat'}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatDistanceToNow(conv.updatedAt, { addSuffix: true })}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="opacity-0 group-hover:opacity-100 h-6 w-6 text-muted-foreground hover:text-destructive"
                    onClick={(e) => {
                      e.stopPropagation();
                      void copilotActions.deleteConversation(conv.id);
                    }}
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

