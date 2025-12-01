import { useState, useEffect } from 'react';
import { Message } from 'ai';
import { useCopilotStore } from '../lib/copilot.store';
import { streamText, type LanguageModel } from 'ai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import { clientTools } from '../lib/client-tools';

// Custom hook to replace useChat for client-side only execution
export function useWorkspaceCopilot() {
  const { activeConversationId, apiKey, provider, openRouterBaseUrl } = useCopilotStore();
  
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Load messages from DB when conversation changes
  useEffect(() => {
    if (activeConversationId) {
      // TODO: Load messages from copilotDB
      // copilotDB.getMessages(activeConversationId).then(setMessages);
    } else {
      setMessages([]);
    }
  }, [activeConversationId]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || !apiKey) return;

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: input,
      createdAt: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      // Select model provider
      let model: LanguageModel;
      
      if (provider === 'anthropic') {
        const anthropic = createAnthropic({ apiKey });
        model = anthropic('claude-3-5-sonnet-20240620');
      } else {
        // OpenRouter uses OpenAI compatibility
        const openai = createOpenAI({ 
          apiKey,
          baseURL: openRouterBaseUrl || 'https://openrouter.ai/api/v1'
        });
        model = openai('anthropic/claude-3.5-sonnet');
      }

      // Stream the response
      const result = await streamText({
        model,
        messages: [...messages, userMessage],
        tools: clientTools,
        maxSteps: 5, // Allow multi-step tool use
        onStepFinish: async ({ toolCalls, toolResults }) => {
           // Optional: track steps
        },
      });

      // Process stream
      let assistantMessage: Message = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: '',
        toolInvocations: [],
        createdAt: new Date(),
      };

      setMessages(prev => [...prev, assistantMessage]);

      for await (const delta of result.fullStream) {
        const type = delta.type;
        
        if (type === 'text-delta') {
            assistantMessage.content += delta.textDelta;
        } else if (type === 'tool-call') {
            // TODO: Handle tool calls - append to assistantMessage.toolInvocations
            // For now, tool handling is simplified
        }
        
        // Update UI
        setMessages(prev => {
            const last = prev[prev.length - 1];
            if (last.id === assistantMessage.id) {
                return [...prev.slice(0, -1), { ...assistantMessage }];
            }
            return prev;
        });
      }

    } catch (error) {
      console.error('Agent error:', error);
      // Add error message
    } finally {
      setIsLoading(false);
    }
  };

  return {
    messages,
    input,
    handleInputChange: (e: any) => setInput(e.target.value),
    handleSubmit,
    isLoading,
    setMessages
  };
}

