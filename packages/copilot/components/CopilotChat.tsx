import { useEffect, useState, useCallback, memo, useMemo, useRef } from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
} from '@/components/ai-elements/conversation';
import { Message, MessageContent } from '@/components/ai-elements/message';
import {
  Tool,
  ToolHeader,
  ToolContent,
  ToolInput,
  ToolOutput,
} from '@/components/ai-elements/tool';
import { useCopilotStore, copilotActions } from '../lib/copilot.store';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Terminal, AlertCircle, RefreshCw, Send, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useWorkspaceContext, contextToSystemPrompt } from '@/hooks/useWorkspaceContext';

/**
 * Isolated chat input component to prevent re-renders from affecting input state
 */
const ChatInput = memo(function ChatInput({
  onSubmit,
  isLoading,
}: {
  onSubmit: (message: string) => void;
  isLoading: boolean;
}) {
  const [input, setInput] = useState('');

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (input.trim() && !isLoading) {
        onSubmit(input);
        setInput('');
      }
    },
    [input, isLoading, onSubmit]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSubmit(e as unknown as React.FormEvent);
      }
    },
    [handleSubmit]
  );

  return (
    <form onSubmit={handleSubmit} className="relative">
      <Textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Ask about your workspace..."
        className={cn(
          'pr-12 min-h-[50px] max-h-[200px] resize-none',
          'bg-muted/50 border-border/50 focus:border-primary/50'
        )}
        rows={1}
      />
      <Button
        type="submit"
        size="icon"
        disabled={isLoading || !input.trim()}
        className="absolute right-2 bottom-2 h-8 w-8"
      >
        <Send className="w-4 h-4" />
      </Button>
    </form>
  );
});

/**
 * Inner chat component - only rendered when apiUrl is available
 */
function CopilotChatInner({ apiUrl }: { apiUrl: string }) {
  // Use reactive hook to ensure transport updates when settings change
  const { activeConversationId, provider, model, openRouterKey, openRouterModel } =
    useCopilotStore();

  // Get reactive workspace context - updates in real-time as stores change
  const workspaceContext = useWorkspaceContext();

  // Use ref to always have latest context without recreating transport
  const contextRef = useRef(workspaceContext);
  contextRef.current = workspaceContext;

  // Create transport for AI SDK v6 with workspace context
  const transport = useMemo(() => {
    return new DefaultChatTransport({
      api: apiUrl,
      // Body is sent with every request - includes live workspace context
      body: () => ({
        provider,
        model,
        openRouterKey: provider === 'openrouter' ? openRouterKey : undefined,
        openRouterModel: provider === 'openrouter' ? openRouterModel : undefined,
        // Include workspace context as JSON
        workspaceContext: contextRef.current,
        // Also include as system prompt text for convenience
        systemContext: contextToSystemPrompt(contextRef.current),
      }),
    });
  }, [apiUrl, provider, model, openRouterKey, openRouterModel]);

  // Setup Vercel AI SDK v6 hook
  const { messages, sendMessage, status, error, setMessages } = useChat({
    id: activeConversationId || 'new',
    transport,
    initialMessages: [],
    maxSteps: 5,
  });

  // Derive loading state from status (v6 uses status instead of isLoading)
  const isLoading = status === 'streaming' || status === 'submitted';

  // Handler for the isolated input component - v6 uses sendMessage
  const handleSendMessage = useCallback(
    (message: string) => {
      sendMessage({ text: message });
    },
    [sendMessage]
  );

  // Load conversation history when ID changes
  useEffect(() => {
    if (activeConversationId) {
      // TODO: Load messages from copilotDB and map to AI SDK format
      // copilotDB.getMessages(activeConversationId).then(msgs => setMessages(msgs));
    } else {
      setMessages([]);
    }
  }, [activeConversationId, setMessages]);

  // Save messages to DB as they come in
  useEffect(() => {
    if (messages.length > 0) {
      const lastMessage = messages[messages.length - 1];
      copilotActions.saveMessage(lastMessage);
    }
  }, [messages]);

  // Determine if error is a connection error
  const isConnectionError =
    error?.message?.includes('fetch') ||
    error?.message?.includes('Failed to fetch') ||
    error?.message?.includes('NetworkError');

  return (
    <Conversation className="h-full flex flex-col">
      <div className="flex items-center justify-between p-4 border-b bg-muted/20">
        <div className="flex items-center gap-2">
          <span className="font-medium">Copilot</span>
          <span className="text-xs text-muted-foreground px-2 py-0.5 rounded-full bg-muted">
            {provider === 'claude-code' ? `Claude ${model}` : 'OpenRouter'}
          </span>
        </div>
        <Button variant="ghost" size="icon" onClick={() => copilotActions.createNewConversation()}>
          <Plus className="w-4 h-4" />
        </Button>
      </div>

      {/* Error banner */}
      {error && (
        <div className="mx-4 mt-4 p-3 rounded-lg bg-destructive/10 border border-destructive/20 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-destructive">
              {isConnectionError ? 'Connection Error' : 'Chat Error'}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {isConnectionError
                ? 'Could not connect to the chat API. The server may not be running.'
                : error.message}
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setMessages([])} className="shrink-0">
            <RefreshCw className="w-4 h-4 mr-1" />
            Clear
          </Button>
        </div>
      )}

      <ConversationContent className="flex-1 overflow-y-auto p-4 space-y-6">
        {messages.length === 0 && !error ? (
          <ConversationEmptyState
            title="How can I help?"
            description={
              provider === 'claude-code'
                ? "I'm Claude with access to Read, Write, Edit, and Bash tools."
                : "I'm here to help with questions and tasks."
            }
            icon={<Terminal className="w-12 h-12 text-muted-foreground/20" />}
          />
        ) : messages.length === 0 && error ? null : (
          messages.map((m) => (
            <Message key={m.id} from={m.role === 'user' ? 'user' : 'assistant'}>
              <MessageContent>
                {/* v6: Render message parts */}
                {m.parts?.map((part, idx) => {
                  if (part.type === 'text') {
                    return (
                      <div key={idx} className="whitespace-pre-wrap">
                        {part.text}
                      </div>
                    );
                  }
                  if (part.type.startsWith('tool-')) {
                    const toolPart = part as {
                      toolCallId: string;
                      title?: string;
                      state: string;
                      input?: unknown;
                      output?: unknown;
                    };
                    return (
                      <Tool key={toolPart.toolCallId} defaultOpen={false}>
                        <ToolHeader
                          type="tool-invocation"
                          title={toolPart.title || 'Tool'}
                          state={
                            toolPart.state === 'output-available'
                              ? 'output-available'
                              : 'input-available'
                          }
                        />
                        <ToolContent>
                          {toolPart.input && <ToolInput input={toolPart.input} />}
                          {toolPart.state === 'output-available' && toolPart.output && (
                            <ToolOutput output={toolPart.output} />
                          )}
                        </ToolContent>
                      </Tool>
                    );
                  }
                  return null;
                })}
              </MessageContent>
            </Message>
          ))
        )}
      </ConversationContent>

      <div className="p-4 border-t bg-background/50 backdrop-blur-sm">
        <ChatInput onSubmit={handleSendMessage} isLoading={isLoading} />
      </div>
    </Conversation>
  );
}

/**
 * Main CopilotChat component - waits for API URL before rendering chat
 */
export function CopilotChat() {
  const [apiUrl, setApiUrl] = useState<string | null>(null);

  useEffect(() => {
    // Get the actual port from the running remote server
    window.remoteServer
      .getConnectionInfo()
      .then((info: { port: number }) => {
        const url = `http://localhost:${info.port}/api/chat`;
        console.log('[CopilotChat] Using API URL:', url);
        setApiUrl(url);
      })
      .catch((err: Error) => {
        console.error('[CopilotChat] Failed to get server info:', err);
        // Fallback to default port
        setApiUrl('http://localhost:7777/api/chat');
      });
  }, []);

  // Show loading state while getting API URL
  if (!apiUrl) {
    return (
      <div className="h-full flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Only render the chat component once we have the URL
  return <CopilotChatInner apiUrl={apiUrl} />;
}
