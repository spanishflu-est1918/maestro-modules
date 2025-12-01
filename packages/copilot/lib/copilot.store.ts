import { proxy, useSnapshot } from 'valtio';
import { copilotDB, type Conversation } from './copilot-db';
import type { Message } from 'ai';

export type CopilotProvider = 'claude-code' | 'openrouter';

interface CopilotState {
  activeConversationId: string | null;
  conversations: Conversation[];
  /** Whether the user has completed initial setup */
  isConfigured: boolean;
  /** Provider to use */
  provider: CopilotProvider;
  /** Model to use: opus, sonnet, or haiku (for claude-code) */
  model: 'opus' | 'sonnet' | 'haiku';
  /** OpenRouter API key */
  openRouterKey: string | null;
  /** OpenRouter model (e.g., 'anthropic/claude-3.5-sonnet') */
  openRouterModel: string;
}

export const copilotStore = proxy<CopilotState>({
  activeConversationId: null,
  conversations: [],
  isConfigured: localStorage.getItem('maestro_copilot_configured') === 'true',
  provider: (localStorage.getItem('maestro_copilot_provider') as CopilotProvider) || 'claude-code',
  model: (localStorage.getItem('maestro_copilot_model') as 'opus' | 'sonnet' | 'haiku') || 'sonnet',
  openRouterKey: localStorage.getItem('maestro_copilot_openrouter_key'),
  openRouterModel: localStorage.getItem('maestro_copilot_openrouter_model') || 'anthropic/claude-3.5-sonnet',
});

export const copilotActions = {

  setProvider(provider: CopilotProvider) {
    copilotStore.provider = provider;
    localStorage.setItem('maestro_copilot_provider', provider);
  },

  setModel(model: 'opus' | 'sonnet' | 'haiku') {
    copilotStore.model = model;
    localStorage.setItem('maestro_copilot_model', model);
  },

  setOpenRouterKey(key: string) {
    copilotStore.openRouterKey = key;
    localStorage.setItem('maestro_copilot_openrouter_key', key);
  },

  setOpenRouterModel(model: string) {
    copilotStore.openRouterModel = model;
    localStorage.setItem('maestro_copilot_openrouter_model', model);
  },

  completeSetup(provider: CopilotProvider, options?: { openRouterKey?: string; openRouterModel?: string }) {
    copilotStore.provider = provider;
    localStorage.setItem('maestro_copilot_provider', provider);
    
    if (provider === 'openrouter') {
      if (options?.openRouterKey) {
        copilotStore.openRouterKey = options.openRouterKey;
        localStorage.setItem('maestro_copilot_openrouter_key', options.openRouterKey);
      }
      if (options?.openRouterModel) {
        copilotStore.openRouterModel = options.openRouterModel;
        localStorage.setItem('maestro_copilot_openrouter_model', options.openRouterModel);
      }
    }
    
    copilotStore.isConfigured = true;
    localStorage.setItem('maestro_copilot_configured', 'true');
  },

  resetSetup() {
    copilotStore.isConfigured = false;
    localStorage.removeItem('maestro_copilot_configured');
  },

  async createNewConversation() {
    const id = crypto.randomUUID();
    const conversation = await copilotDB.createConversation(id);
    copilotStore.conversations.unshift(conversation);
    copilotStore.activeConversationId = id;
    return id;
  },

  async loadConversations() {
    const conversations = await copilotDB.listConversations();
    // Sort by updated desc
    copilotStore.conversations = conversations.sort((a, b) => b.updatedAt - a.updatedAt);
  },

  async deleteConversation(id: string) {
    await copilotDB.deleteConversation(id);
    copilotStore.conversations = copilotStore.conversations.filter((c) => c.id !== id);
    if (copilotStore.activeConversationId === id) {
      copilotStore.activeConversationId = null;
    }
  },

  setActiveConversation(id: string) {
    copilotStore.activeConversationId = id;
  },

  async saveMessage(message: Message) {
    if (!copilotStore.activeConversationId) return;
    await copilotDB.saveMessage(copilotStore.activeConversationId, message);
    // Refresh conversations list to update timestamps/titles
    await this.loadConversations();
  },
};

// Initialize
copilotActions.loadConversations().catch(console.error);

export function useCopilotStore() {
  return useSnapshot(copilotStore);
}

