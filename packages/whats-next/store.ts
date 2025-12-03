/**
 * What's Next Store
 *
 * Global store for "what's next" focus text per space.
 * Uses persistWithHistory for IndexedDB persistence.
 */

import { useSnapshot } from 'valtio';
import { persistWithHistory } from '@/lib/persist-with-history';

/**
 * What's Next store state
 */
interface WhatsNextState {
  /** Focus text keyed by spaceId */
  next: Record<string, string>;
}

// Create proxy with history and IndexedDB persistence
const { history: whatsNextHistory } = await persistWithHistory<WhatsNextState>(
  {
    next: {},
  },
  'maestro-whats-next',
  {
    debounceTime: 500, // Save quickly for responsive feel
  }
);

export { whatsNextHistory };

// Getter that always returns current value
export const getWhatsNextStore = () => whatsNextHistory.value;

/**
 * Hook to get reactive what's next state
 */
export function useWhatsNextStore() {
  const { value } = useSnapshot(whatsNextHistory);
  return value;
}

// Convenience export
export const whatsNextStore = whatsNextHistory.value;

/**
 * What's Next actions
 */
export const whatsNextActions = {
  /**
   * Get focus text for a space
   */
  getNext(spaceId: string): string | null {
    const store = getWhatsNextStore();
    return store.next[spaceId] ?? null;
  },

  /**
   * Set focus text for a space
   */
  setNext(spaceId: string, text: string | null): void {
    const store = getWhatsNextStore();
    if (text) {
      store.next[spaceId] = text;
    } else {
      delete store.next[spaceId];
    }
  },

  /**
   * Clear focus text for a space
   */
  clearNext(spaceId: string): void {
    const store = getWhatsNextStore();
    delete store.next[spaceId];
  },

  /**
   * Delete data for a space (when space is deleted)
   */
  deleteSpace(spaceId: string): void {
    const store = getWhatsNextStore();
    delete store.next[spaceId];
  },
};
