import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { UIMessage } from 'ai';

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}

export interface StoredMessage extends UIMessage {
  conversationId: string;
  createdAt: number;
}

interface CopilotDB extends DBSchema {
  conversations: {
    key: string;
    value: Conversation;
    indexes: { 'by-updated': number };
  };
  messages: {
    key: string;
    value: StoredMessage;
    indexes: { 'by-conversation': string };
  };
}

const DB_NAME = 'maestro-copilot-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<CopilotDB>>;

function getDB() {
  if (dbPromise === undefined) {
    dbPromise = openDB<CopilotDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        // Conversations store
        if (!db.objectStoreNames.contains('conversations')) {
          const store = db.createObjectStore('conversations', { keyPath: 'id' });
          store.createIndex('by-updated', 'updatedAt');
        }

        // Messages store
        if (!db.objectStoreNames.contains('messages')) {
          const store = db.createObjectStore('messages', { keyPath: 'id' });
          store.createIndex('by-conversation', 'conversationId');
        }
      },
    });
  }
  return dbPromise;
}

export const copilotDB = {
  async createConversation(id: string, title = 'New Chat') {
    const db = await getDB();
    const now = Date.now();
    const conversation: Conversation = {
      id,
      title,
      createdAt: now,
      updatedAt: now,
    };
    await db.put('conversations', conversation);
    return conversation;
  },

  async getConversation(id: string) {
    const db = await getDB();
    return db.get('conversations', id);
  },

  async listConversations() {
    const db = await getDB();
    return db.getAllFromIndex('conversations', 'by-updated');
  },

  async deleteConversation(id: string) {
    const db = await getDB();
    const tx = db.transaction(['conversations', 'messages'], 'readwrite');
    
    // Delete conversation
    await tx.objectStore('conversations').delete(id);
    
    // Delete associated messages
    const messagesIndex = tx.objectStore('messages').index('by-conversation');
    let cursor = await messagesIndex.openCursor(IDBKeyRange.only(id));
    
    while (cursor) {
      await cursor.delete();
      cursor = await cursor.continue();
    }
    
    await tx.done;
  },

  async saveMessage(conversationId: string, message: UIMessage) {
    const db = await getDB();
    const tx = db.transaction(['conversations', 'messages'], 'readwrite');
    
    // Save message
    const storedMessage: StoredMessage = {
      ...message,
      conversationId,
      createdAt: Date.now(),
    };
    await tx.objectStore('messages').put(storedMessage);
    
    // Update conversation timestamp
    const conversation = await tx.objectStore('conversations').get(conversationId);
    if (conversation) {
      conversation.updatedAt = Date.now();
      // Update title if it's the first user message and title is default
      if (message.role === 'user' && conversation.title === 'New Chat') {
        // UIMessage has parts instead of content - extract text from first text part
        const firstTextPart = message.parts?.find((p) => p.type === 'text') as { type: 'text'; text: string } | undefined;
        const text = firstTextPart?.text || '';
        conversation.title = text.slice(0, 30) + (text.length > 30 ? '...' : '');
      }
      await tx.objectStore('conversations').put(conversation);
    }
    
    await tx.done;
  },

  async getMessages(conversationId: string) {
    const db = await getDB();
    return db.getAllFromIndex('messages', 'by-conversation', conversationId);
  },
};
