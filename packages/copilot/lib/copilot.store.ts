import { proxy, useSnapshot } from 'valtio';
import { persist } from 'valtio-persist';
import { IndexedDBStrategy } from 'valtio-persist/indexed-db';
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
  /** OpenRouter API key - NOT persisted here, stored in keychain */
  openRouterKey: string | null;
  /** OpenRouter model (e.g., 'anthropic/claude-3.5-sonnet') */
  openRouterModel: string;
}

const secureStoreAvailable =
  typeof window !== 'undefined' && typeof window.secureStore?.getOpenRouterKey === 'function';

// Create persisted store - same pattern as profile.store.ts
const { store: copilotStore } = await persist<CopilotState>(
  {
    activeConversationId: null,
    conversations: [],
    isConfigured: false,
    provider: 'claude-code',
    model: 'sonnet',
    openRouterKey: null,
    openRouterModel: 'anthropic/claude-3.5-sonnet',
  },
  'maestro-copilot',
  {
    storageStrategy: IndexedDBStrategy,
    debounceTime: 500,
    omit: ['openRouterKey', 'conversations', 'activeConversationId'],
  }
);

export const copilotActions = {

  setProvider(provider: CopilotProvider) {
    copilotStore.provider = provider;
  },

  setModel(model: 'opus' | 'sonnet' | 'haiku') {
    copilotStore.model = model;
  },

  async setOpenRouterKey(key: string) {
    copilotStore.openRouterKey = key;
    // Persist to keychain
    if (secureStoreAvailable) {
      try {
        await window.secureStore.setOpenRouterKey(key);
        console.log('[Copilot] Successfully saved OpenRouter key to keychain');
      } catch (err) {
        console.error('[Copilot] Failed to persist OpenRouter key to keychain:', err);
        throw new Error('Failed to save API key securely. Please try again or check system keychain access.');
      }
    } else {
      throw new Error('Secure storage is not available. Cannot save API key.');
    }
  },

  setOpenRouterModel(model: string) {
    copilotStore.openRouterModel = model;
  },

  async completeSetup(provider: CopilotProvider, options?: { openRouterKey?: string; openRouterModel?: string }) {
    console.log('[Copilot] completeSetup called:', { 
      provider, 
      hasOptions: Boolean(options),
      hasKey: Boolean(options?.openRouterKey), 
      keyLength: options?.openRouterKey?.length,
      model: options?.openRouterModel 
    });
    
    copilotStore.provider = provider;
    
    if (provider === 'openrouter') {
      console.log('[Copilot] Provider is openrouter, checking for key...');
      if (options?.openRouterKey) {
        copilotStore.openRouterKey = options.openRouterKey;
        console.log('[Copilot] Saving OpenRouter key...');
        await copilotActions.setOpenRouterKey(options.openRouterKey);
        console.log('[Copilot] Key save completed');
      } else {
        console.warn('[Copilot] No OpenRouter key provided in options!');
      }
      if (options?.openRouterModel) {
        copilotStore.openRouterModel = options.openRouterModel;
        console.log('[Copilot] Saved OpenRouter model:', options.openRouterModel);
      }
    }
    
    copilotStore.isConfigured = true;
    console.log('[Copilot] Setup complete! isConfigured:', copilotStore.isConfigured);
  },

  resetSetup() {
    copilotStore.isConfigured = false;
    copilotStore.provider = 'claude-code';
    copilotStore.openRouterKey = null;
    copilotStore.openRouterModel = 'anthropic/claude-3.5-sonnet';
    // Clear keychain
    if (secureStoreAvailable) {
      void window.secureStore.deleteOpenRouterKey().catch(console.error);
    }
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

// Hydrate OpenRouter key from keychain on startup
async function hydrateOpenRouterKey() {
  if (!secureStoreAvailable) return;
  
  try {
    const key = await window.secureStore.getOpenRouterKey();
    if (key) {
      copilotStore.openRouterKey = key;
      console.log('[Copilot] Loaded OpenRouter key from keychain');
    }
  } catch (err) {
    console.error('[Copilot] Failed to load OpenRouter key from keychain:', err);
  }
}

// Initialize
copilotActions.loadConversations().catch(console.error);
hydrateOpenRouterKey().catch(console.error);

export function useCopilotStore() {
  return useSnapshot(copilotStore);
}

export { copilotStore };
