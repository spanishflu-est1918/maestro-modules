import { copilotDB, type Conversation } from './copilot-db';
import type { UIMessage } from 'ai';
import { persistWithHistory } from '@/lib/persist-with-history';
import { OPENROUTER_KEY } from '../constants';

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
  typeof window !== 'undefined' && typeof window.secureStore?.getItem === 'function';

// Top-level await - store is ready before app renders
const {
  history: copilotHistory,
  useStore: useCopilotStoreInternal,
  persist: persistCopilot,
} = await persistWithHistory<CopilotState>(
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

// Initialize store data (called by module onload)
// Note: OpenRouter key is loaded lazily on first use to avoid keychain prompts on startup
export async function initCopilotStore(): Promise<void> {
  // Load conversations from IndexedDB
  await copilotActions.loadConversations();
}

// Getter for store
export function getCopilotStore() {
  return copilotHistory.value;
}

// Track if we've loaded the key from keychain
let openRouterKeyLoaded = false;

/**
 * Lazy-load OpenRouter key from keychain on first access.
 * This avoids keychain password prompts on app startup.
 */
export async function getOpenRouterKey(): Promise<string | null> {
  // Return cached value if already loaded
  if (openRouterKeyLoaded) {
    return copilotHistory.value.openRouterKey;
  }

  // First access - load from keychain
  if (secureStoreAvailable) {
    try {
      const key = await window.secureStore.getItem(OPENROUTER_KEY);
      if (key) {
        copilotHistory.value.openRouterKey = key;
        console.debug('[Copilot] Loaded OpenRouter key from keychain');
      }
    } catch (err) {
      console.error('[Copilot] Failed to load OpenRouter key from keychain:', err);
    }
  }

  openRouterKeyLoaded = true;
  return copilotHistory.value.openRouterKey;
}

export const copilotActions = {

  setProvider(provider: CopilotProvider) {
    // Store is always initialized via top-level await
    copilotHistory.value.provider = provider;
  },

  setModel(model: 'opus' | 'sonnet' | 'haiku') {
    // Store is always initialized via top-level await
    copilotHistory.value.model = model;
  },

  async setOpenRouterKey(key: string) {
    // Store is always initialized via top-level await
    copilotHistory.value.openRouterKey = key;
    openRouterKeyLoaded = true; // Mark as loaded since we now have a value
    // Persist to keychain
    if (secureStoreAvailable) {
      try {
        await window.secureStore.setItem(OPENROUTER_KEY, key);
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
    // Store is always initialized via top-level await
    copilotHistory.value.openRouterModel = model;
  },

  async completeSetup(provider: CopilotProvider, options?: { openRouterKey?: string; openRouterModel?: string }) {
    // Store is always initialized via top-level await
    console.debug('[Copilot] completeSetup called:', {
      provider,
      hasOptions: Boolean(options),
      hasKey: Boolean(options?.openRouterKey),
      keyLength: options?.openRouterKey?.length,
      model: options?.openRouterModel
    });

    copilotHistory.value.provider = provider;

    if (provider === 'openrouter') {
      console.debug('[Copilot] Provider is openrouter, checking for key...');
      if (options?.openRouterKey) {
        copilotHistory.value.openRouterKey = options.openRouterKey;
        console.debug('[Copilot] Saving OpenRouter key...');
        await copilotActions.setOpenRouterKey(options.openRouterKey);
        console.debug('[Copilot] Key save completed');
      } else {
        console.warn('[Copilot] No OpenRouter key provided in options!');
      }
      if (options?.openRouterModel) {
        copilotHistory.value.openRouterModel = options.openRouterModel;
        console.debug('[Copilot] Saved OpenRouter model:', options.openRouterModel);
      }
    }

    copilotHistory.value.isConfigured = true;
    console.debug('[Copilot] Setup complete! isConfigured:', copilotHistory.value.isConfigured);

    // Force immediate save instead of waiting for debounced save
    await persistCopilot();
  },

  resetSetup() {
    // Store is always initialized via top-level await
    copilotHistory.value.isConfigured = false;
    copilotHistory.value.provider = 'claude-code';
    copilotHistory.value.openRouterKey = null;
    copilotHistory.value.openRouterModel = 'anthropic/claude-3.5-sonnet';
    openRouterKeyLoaded = true; // Mark as loaded (we cleared it, no need to check keychain)
    // Clear keychain
    if (secureStoreAvailable) {
      void window.secureStore.removeItem(OPENROUTER_KEY).catch(console.error);
    }
  },

  async createNewConversation() {
    // Store is always initialized via top-level await
    const id = crypto.randomUUID();
    const conversation = await copilotDB.createConversation(id);
    copilotHistory.value.conversations.unshift(conversation);
    copilotHistory.value.activeConversationId = id;
    await persistCopilot();
    return id;
  },

  async loadConversations() {
    // Store is always initialized via top-level await
    const conversations = await copilotDB.listConversations();
    // Sort by updated desc
    copilotHistory.value.conversations = conversations.sort((a, b) => b.updatedAt - a.updatedAt);
    await persistCopilot();
  },

  async deleteConversation(id: string) {
    // Store is always initialized via top-level await
    await copilotDB.deleteConversation(id);
    copilotHistory.value.conversations = copilotHistory.value.conversations.filter((c) => c.id !== id);
    if (copilotHistory.value.activeConversationId === id) {
      copilotHistory.value.activeConversationId = null;
    }
    await persistCopilot();
  },

  setActiveConversation(id: string) {
    // Store is always initialized via top-level await
    copilotHistory.value.activeConversationId = id;
    void persistCopilot();
  },

  async saveMessage(message: UIMessage) {
    // Store is always initialized via top-level await
    if (!copilotHistory.value.activeConversationId) return;
    void copilotDB.saveMessage(copilotHistory.value.activeConversationId, message);
    // Refresh conversations list to update timestamps/titles
    await this.loadConversations();
  },
};

export const useCopilotStore = useCopilotStoreInternal;
