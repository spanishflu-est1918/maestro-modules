import { useSnapshot } from 'valtio';
import { copilotDB, type Conversation } from './copilot-db';
import type { UIMessage } from 'ai';
import { persistWithHistory, type PersistWithHistoryResult } from '@/lib/persist-with-history';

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

// Store will be initialized by the module
let copilotStorage: PersistWithHistoryResult<CopilotState> | null = null;

// Initialize store
export async function initCopilotStore(): Promise<void> {
  // Create the store with persistWithHistory
  copilotStorage = await persistWithHistory<CopilotState>(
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
      // Don't persist these - they're managed separately
      omit: ['openRouterKey', 'conversations', 'activeConversationId'],
    }
  );

  // Hydrate OpenRouter key from keychain
  await hydrateOpenRouterKey();

  // Load conversations
  await copilotActions.loadConversations();
}

// Getter for store
export function getCopilotStore() {
  if (!copilotStorage) {
    throw new Error('[Copilot] Store not initialized. Call initCopilotStore first.');
  }
  return copilotStorage.history.value;
}

// Hydrate OpenRouter key from keychain
async function hydrateOpenRouterKey() {
  if (!secureStoreAvailable || !copilotStorage) return;

  try {
    const key = await window.secureStore.getOpenRouterKey();
    if (key) {
      copilotStorage.history.value.openRouterKey = key;
      console.debug('[Copilot] Loaded OpenRouter key from keychain');
    }
  } catch (err) {
    console.error('[Copilot] Failed to load OpenRouter key from keychain:', err);
  }
}

export const copilotActions = {

  setProvider(provider: CopilotProvider) {
    if (!copilotStorage) throw new Error('[Copilot] Store not initialized');
    copilotStorage.history.value.provider = provider;
  },

  setModel(model: 'opus' | 'sonnet' | 'haiku') {
    if (!copilotStorage) throw new Error('[Copilot] Store not initialized');
    copilotStorage.history.value.model = model;
  },

  async setOpenRouterKey(key: string) {
    if (!copilotStorage) throw new Error('[Copilot] Store not initialized');
    copilotStorage.history.value.openRouterKey = key;
    // Persist to keychain
    if (secureStoreAvailable) {
      try {
        await window.secureStore.setOpenRouterKey(key);
        console.debug('[Copilot] Successfully saved OpenRouter key to keychain');
      } catch (err) {
        console.error('[Copilot] Failed to persist OpenRouter key to keychain:', err);
        throw new Error('Failed to save API key securely. Please try again or check system keychain access.');
      }
    } else {
      throw new Error('Secure storage is not available. Cannot save API key.');
    }
  },

  setOpenRouterModel(model: string) {
    if (!copilotStorage) throw new Error('[Copilot] Store not initialized');
    copilotStorage.history.value.openRouterModel = model;
  },

  async completeSetup(provider: CopilotProvider, options?: { openRouterKey?: string; openRouterModel?: string }) {
    if (!copilotStorage) throw new Error('[Copilot] Store not initialized');
    console.debug('[Copilot] completeSetup called:', {
      provider,
      hasOptions: Boolean(options),
      hasKey: Boolean(options?.openRouterKey),
      keyLength: options?.openRouterKey?.length,
      model: options?.openRouterModel
    });

    copilotStorage.history.value.provider = provider;

    if (provider === 'openrouter') {
      console.debug('[Copilot] Provider is openrouter, checking for key...');
      if (options?.openRouterKey) {
        copilotStorage.history.value.openRouterKey = options.openRouterKey;
        console.debug('[Copilot] Saving OpenRouter key...');
        await copilotActions.setOpenRouterKey(options.openRouterKey);
        console.debug('[Copilot] Key save completed');
      } else {
        console.warn('[Copilot] No OpenRouter key provided in options!');
      }
      if (options?.openRouterModel) {
        copilotStorage.history.value.openRouterModel = options.openRouterModel;
        console.debug('[Copilot] Saved OpenRouter model:', options.openRouterModel);
      }
    }

    copilotStorage.history.value.isConfigured = true;
    console.debug('[Copilot] Setup complete! isConfigured:', copilotStorage.history.value.isConfigured);

    // Force immediate save instead of waiting for debounced save
    await copilotStorage.persist();
  },

  resetSetup() {
    if (!copilotStorage) throw new Error('[Copilot] Store not initialized');
    copilotStorage.history.value.isConfigured = false;
    copilotStorage.history.value.provider = 'claude-code';
    copilotStorage.history.value.openRouterKey = null;
    copilotStorage.history.value.openRouterModel = 'anthropic/claude-3.5-sonnet';
    // Clear keychain
    if (secureStoreAvailable) {
      void window.secureStore.deleteOpenRouterKey().catch(console.error);
    }
  },

  async createNewConversation() {
    if (!copilotStorage) throw new Error('[Copilot] Store not initialized');
    const id = crypto.randomUUID();
    const conversation = await copilotDB.createConversation(id);
    copilotStorage.history.value.conversations.unshift(conversation);
    copilotStorage.history.value.activeConversationId = id;
    await copilotStorage.persist();
    return id;
  },

  async loadConversations() {
    if (!copilotStorage) throw new Error('[Copilot] Store not initialized');
    const conversations = await copilotDB.listConversations();
    // Sort by updated desc
    copilotStorage.history.value.conversations = conversations.sort((a, b) => b.updatedAt - a.updatedAt);
    await copilotStorage.persist();
  },

  async deleteConversation(id: string) {
    if (!copilotStorage) throw new Error('[Copilot] Store not initialized');
    await copilotDB.deleteConversation(id);
    copilotStorage.history.value.conversations = copilotStorage.history.value.conversations.filter((c) => c.id !== id);
    if (copilotStorage.history.value.activeConversationId === id) {
      copilotStorage.history.value.activeConversationId = null;
    }
    await copilotStorage.persist();
  },

  setActiveConversation(id: string) {
    if (!copilotStorage) throw new Error('[Copilot] Store not initialized');
    copilotStorage.history.value.activeConversationId = id;
    void copilotStorage.persist();
  },

  async saveMessage(message: UIMessage) {
    if (!copilotStorage) throw new Error('[Copilot] Store not initialized');
    if (!copilotStorage.history.value.activeConversationId) return;
    void copilotDB.saveMessage(copilotStorage.history.value.activeConversationId, message);
    // Refresh conversations list to update timestamps/titles
    await this.loadConversations();
  },
};

export function useCopilotStore() {
  if (!copilotStorage) {
    throw new Error('[Copilot] Store not initialized. Call initCopilotStore first.');
  }
  return useSnapshot(copilotStorage.history).value;
}
