import { useEffect } from 'react';
import { useChat } from '@ai-sdk/react';
import { Conversation, ConversationContent, ConversationEmptyState } from '@/components/ai-elements/conversation';
import { Message, MessageContent, MessageInput } from '@/components/ai-elements/message';
import { Tool, ToolHeader, ToolContent, ToolInput, ToolOutput } from '@/components/ai-elements/tool';
import { useCopilotStore, copilotActions } from '../lib/copilot.store';
import { Button } from '@/components/ui/button';
import { Plus, Terminal } from 'lucide-react';

// Remote server port where the chat API is hosted
const CHAT_API_URL = 'http://localhost:7777/api/chat';

export function CopilotChat() {
  const { activeConversationId, provider, model, openRouterKey, openRouterModel } = useCopilotStore();

  // Setup Vercel AI SDK hook - uses Claude Code or OpenRouter via Hono backend
  const { messages, input, handleInputChange, handleSubmit, isLoading, setMessages } = useChat({
    id: activeConversationId || 'new',
    api: CHAT_API_URL,
    body: { 
      provider,
      model,
      openRouterKey: provider === 'openrouter' ? openRouterKey : undefined,
      openRouterModel: provider === 'openrouter' ? openRouterModel : undefined,
    },
    initialMessages: [],
  });

  // Load conversation history when ID changes
  useEffect(() => {
    if (activeConversationId) {
      // TODO: Load messages from copilotDB and map to AI SDK format
      // copilotDB.getMessages(activeConversationId).then(msgs => setMessages(msgs));
    } else {
      setMessages([]);
    }
  }, [activeConversationId]);

  // Save messages to DB as they come in
  useEffect(() => {
    if (messages.length > 0) {
      const lastMessage = messages[messages.length - 1];
      copilotActions.saveMessage(lastMessage);
    }
  }, [messages]);

  return (
    <Conversation className="h-full flex flex-col">
      <div className="flex items-center justify-between p-4 border-b bg-muted/20">
        <div className="flex items-center gap-2">
          <span className="font-medium">Copilot</span>
          <span className="text-xs text-muted-foreground px-2 py-0.5 rounded-full bg-muted">
            Claude Code
          </span>
        </div>
        <Button variant="ghost" size="icon" onClick={() => copilotActions.createNewConversation()}>
          <Plus className="w-4 h-4" />
        </Button>
      </div>

      <ConversationContent className="flex-1 overflow-y-auto p-4 space-y-6">
        {messages.length === 0 ? (
          <ConversationEmptyState
            title="How can I help?"
            description="I have access to your open tabs, notes, and terminal."
            icon={<Terminal className="w-12 h-12 text-muted-foreground/20" />}
          >
            <div className="flex flex-wrap justify-center gap-2 mt-4">
              <SuggestionChip label="Summarize active tab" onClick={() => { /* set input */ }} />
              <SuggestionChip label="Search notes for 'project'" onClick={() => { /* set input */ }} />
              <SuggestionChip label="List open spaces" onClick={() => { /* set input */ }} />
            </div>
          </ConversationEmptyState>
        ) : (
          messages.map((m) => (
            <Message key={m.id} from={m.role === 'user' ? 'user' : 'assistant'}>
              <MessageContent>
                {/* Render text content */}
                {m.content && <div className="whitespace-pre-wrap">{m.content}</div>}
                
                {/* Render tool invocations */}
                {m.toolInvocations?.map((tool) => (
                  <Tool key={tool.toolCallId} defaultOpen={false}>
                    <ToolHeader 
                      type="tool-invocation" 
                      title={tool.toolName} 
                      state={tool.state === 'result' ? 'output-available' : 'input-available'} // Map state
                    />
                    <ToolContent>
                      <ToolInput input={tool.args} />
                      {tool.state === 'result' && (
                        <ToolOutput output={tool.result} />
                      )}
                    </ToolContent>
                  </Tool>
                ))}
              </MessageContent>
            </Message>
          ))
        )}
      </ConversationContent>
      
      <div className="p-4 border-t bg-background/50 backdrop-blur-sm">
        <form onSubmit={handleSubmit} className="relative">
          <MessageInput 
            value={input} 
            onChange={handleInputChange}
            placeholder="Ask about your workspace..."
            className="pr-12 min-h-[50px]"
          />
          <Button 
            type="submit" 
            size="icon" 
            disabled={isLoading || !input.trim()}
            className="absolute right-2 bottom-2 h-8 w-8"
          >
            <Plus className="w-4 h-4 rotate-90" /> 
          </Button>
        </form>
      </div>
    </Conversation>
  );
}

function SuggestionChip({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className="text-xs px-3 py-1.5 rounded-full bg-muted hover:bg-muted/80 transition-colors border border-border"
    >
      {label}
    </button>
  );
}

