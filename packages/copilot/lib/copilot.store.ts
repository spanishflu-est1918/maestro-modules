import { proxy, useSnapshot, subscribe } from 'valtio';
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

// Create store with valtio proxy
export const copilotStore = proxy<CopilotState>({
  activeConversationId: null,
  conversations: [],
  isConfigured: false,
  provider: 'claude-code',
  model: 'sonnet',
  openRouterKey: null,
  openRouterModel: 'anthropic/claude-3.5-sonnet',
});

// Persistence using module storage API
let saveTimeout: NodeJS.Timeout | undefined;

async function loadPersisted() {
  if (typeof window === 'undefined' || !window.copilotModule) return;
  
  try {
    const data = await window.copilotModule.loadData<Partial<CopilotState>>();
    if (data) {
      if (data.isConfigured !== undefined) copilotStore.isConfigured = data.isConfigured;
      if (data.provider) copilotStore.provider = data.provider;
      if (data.model) copilotStore.model = data.model;
      if (data.openRouterModel) copilotStore.openRouterModel = data.openRouterModel;
      console.log('[Copilot] Loaded persisted data from module storage');
    }
  } catch (err) {
    console.error('[Copilot] Failed to load persisted data:', err);
  }
}

async function savePersisted() {
  if (typeof window === 'undefined' || !window.copilotModule) return;
  
  try {
    await window.copilotModule.saveData({
      isConfigured: copilotStore.isConfigured,
      provider: copilotStore.provider,
      model: copilotStore.model,
      openRouterModel: copilotStore.openRouterModel,
    });
  } catch (err) {
    console.error('[Copilot] Failed to save persisted data:', err);
  }
}

function debouncedSave() {
  clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    void savePersisted();
  }, 500);
}

// Subscribe to store changes
subscribe(copilotStore, () => {
  debouncedSave();
});

// Initialize persistence - load data and start watching
export async function initCopilotPersistence() {
  await loadPersisted();
  // Hydrate OpenRouter key from keychain
  await hydrateOpenRouterKey();
  // Load conversations
  await copilotActions.loadConversations();
}

// Hydrate OpenRouter key from keychain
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
    
    // Force immediate save instead of waiting for debounced save
    await savePersisted();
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

export function useCopilotStore() {
  return useSnapshot(copilotStore);
}
