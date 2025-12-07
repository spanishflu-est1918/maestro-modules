/**
 * Inbox Module
 *
 * Provides a persistent inbox space and transfer system:
 * - Inbox Space: Always-present landing zone with well-known ID 'inbox'
 * - Transfer API: Registration system for content modules to implement transfers
 * - MCP Tools: transfer_item, get_inbox_contents, get_inbox_count
 * - Status Bar: Badge showing inbox item count
 *
 * The transfer system is general-purpose - items can move between ANY spaces,
 * not just to/from inbox. Content modules (notes, tasks, etc.) register their
 * own transfer handlers.
 */

import { z } from 'zod';
import { MaestroModule, contributionRegistry } from '@/lib/maestro-sdk';
import { getSpacesStore } from '@/stores/spaces.store';
import { protectedSpacesRegistry } from '@/lib/protected-spaces-registry';
import { INBOX_SPACE_ID, INBOX_COLOR } from './constants';
import { InboxStatusBarItem } from './components/InboxStatusBarItem';

export default class InboxModule extends MaestroModule {
  onload(): void {
    // Register inbox as a protected space (cannot be deleted/archived)
    protectedSpacesRegistry.register(INBOX_SPACE_ID);

    this.ensureInboxExists();
    this.registerStatusBar();
    this.registerMcpTools();
    console.debug('[InboxModule] Loaded');
  }

  onunload(): void {
    protectedSpacesRegistry.unregister(INBOX_SPACE_ID);
    console.debug('[InboxModule] Unloaded');
  }

  /**
   * Create the inbox space if it doesn't exist.
   * The inbox is a special space that cannot be deleted, archived, or moved.
   */
  private ensureInboxExists(): void {
    const store = getSpacesStore();
    if (!store.spaces[INBOX_SPACE_ID]) {
      store.spaces[INBOX_SPACE_ID] = {
        id: INBOX_SPACE_ID,
        name: 'Inbox',
        parentId: null,
        color: INBOX_COLOR,
        archived: false,
        createdAt: Date.now(),
        lastActiveAt: Date.now(),
      };
      console.debug('[InboxModule] Created inbox space');
    }
  }

  /**
   * Register status bar item showing inbox count badge
   */
  private registerStatusBar(): void {
    this.addStatusBarItem({
      id: 'inbox-count',
      component: InboxStatusBarItem,
      position: 'left',
      order: 10,
    });
  }

  /**
   * Register MCP tools for AI to interact with the transfer system
   */
  private registerMcpTools(): void {
    // transfer_item - Move an item to another space
    this.registerMcpTool({
      name: 'transfer_item',
      description: 'Transfer an item (tab, note, task, etc.) to another space',
      inputSchema: z.object({
        itemType: z.string().describe('Content type (e.g., "tab", "note", "task")'),
        itemId: z.string().describe('ID of the item to transfer'),
        toSpaceId: z.string().describe('Target space ID'),
      }),
      handler: async ({ itemType, itemId, toSpaceId }) => {
        const handler = contributionRegistry.getTransferHandler(itemType);
        if (!handler) {
          return {
            content: [{ type: 'text', text: `Unknown content type: ${itemType}. Available types: ${this.getAvailableContentTypes()}` }],
            isError: true,
          };
        }

        // Check if transfer is allowed
        if (handler.canTransfer && !handler.canTransfer(itemId, toSpaceId)) {
          return {
            content: [{ type: 'text', text: `Transfer not allowed for ${itemType} ${itemId} to space ${toSpaceId}` }],
            isError: true,
          };
        }

        try {
          await handler.transfer(itemId, toSpaceId);
          return {
            content: [{ type: 'text', text: `Successfully transferred ${itemType} to space ${toSpaceId}` }],
          };
        } catch (error) {
          return {
            content: [{ type: 'text', text: `Failed to transfer: ${error instanceof Error ? error.message : String(error)}` }],
            isError: true,
          };
        }
      },
    });

    // get_inbox_contents - List all items in inbox
    this.registerMcpTool({
      name: 'get_inbox_contents',
      description: 'Get all items currently in the inbox space, grouped by content type',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
      handler: () => {
        const handlers = contributionRegistry.getAllTransferHandlers();
        const contents: Record<string, unknown[]> = {};
        let totalCount = 0;

        for (const handler of handlers) {
          const items = handler.getTransferableItems(INBOX_SPACE_ID);
          if (items.length > 0) {
            contents[handler.contentType] = items;
            totalCount += items.length;
          }
        }

        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              spaceId: INBOX_SPACE_ID,
              totalCount,
              ...contents,
            }, null, 2),
          }],
        };
      },
    });

    // get_inbox_count - Quick count of inbox items
    this.registerMcpTool({
      name: 'get_inbox_count',
      description: 'Get the total count of items in the inbox',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
      handler: () => {
        const handlers = contributionRegistry.getAllTransferHandlers();
        const counts: Record<string, number> = {};
        let total = 0;

        for (const handler of handlers) {
          const count = handler.getTransferableItems(INBOX_SPACE_ID).length;
          if (count > 0) {
            counts[handler.contentType] = count;
            total += count;
          }
        }

        return {
          content: [{
            type: 'text',
            text: JSON.stringify({ total, byType: counts }),
          }],
        };
      },
    });

    // list_transfer_handlers - List available transfer handlers
    this.registerMcpTool({
      name: 'list_transfer_handlers',
      description: 'List all registered transfer handlers (content types that support transfers)',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
      handler: () => {
        const handlers = contributionRegistry.getAllTransferHandlers();
        const list = handlers.map(h => ({
          contentType: h.contentType,
          label: h.label,
          icon: h.icon,
          moduleId: h.moduleId,
        }));

        return {
          content: [{
            type: 'text',
            text: JSON.stringify({ handlers: list, count: list.length }, null, 2),
          }],
        };
      },
    });

    // get_space_contents - List items in any space
    this.registerMcpTool({
      name: 'get_space_contents',
      description: 'Get all transferable items in a specific space',
      inputSchema: z.object({
        spaceId: z.string().describe('ID of the space to list contents from'),
      }),
      annotations: { readOnlyHint: true },
      handler: ({ spaceId }) => {
        const store = getSpacesStore();
        const space = store.spaces[spaceId];

        if (!space) {
          return {
            content: [{ type: 'text', text: `Space not found: ${spaceId}` }],
            isError: true,
          };
        }

        const handlers = contributionRegistry.getAllTransferHandlers();
        const contents: Record<string, unknown[]> = {};
        let totalCount = 0;

        for (const handler of handlers) {
          const items = handler.getTransferableItems(spaceId);
          if (items.length > 0) {
            contents[handler.contentType] = items;
            totalCount += items.length;
          }
        }

        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              spaceId,
              spaceName: space.name,
              totalCount,
              ...contents,
            }, null, 2),
          }],
        };
      },
    });
  }

  /**
   * Get comma-separated list of available content types
   */
  private getAvailableContentTypes(): string {
    const handlers = contributionRegistry.getAllTransferHandlers();
    if (handlers.length === 0) {
      return '(none registered)';
    }
    return handlers.map(h => h.contentType).join(', ');
  }
}
