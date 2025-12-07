/**
 * Workspace Tools Bridge (Renderer Side)
 *
 * Listens for tool execution requests from main process
 * and executes them using shared workspace-actions library.
 *
 * Note: Uses lazy imports via workspace-actions to avoid top-level await issues.
 *
 * IMPORTANT: This bridge only handles CORE workspace actions.
 * Module-specific tools (notes, tasks, agents) should be handled
 * by those modules via their own tool registrations.
 */

import * as WorkspaceActions from '@/lib/workspace-actions';

// Tool implementations using shared workspace-actions library
const toolImplementations: Record<string, (args: Record<string, unknown>) => Promise<unknown>> = {
  get_workspace_summary: async () => {
    return WorkspaceActions.getWorkspaceSummary();
  },

  get_active_tab: async () => {
    return WorkspaceActions.getActiveTab();
  },

  list_spaces: async (args) => {
    const includeArchived = (args.includeArchived as boolean) || false;
    return WorkspaceActions.listSpaces(includeArchived);
  },

  list_tabs: async (args) => {
    const spaceId = args.spaceId as string | undefined;
    return WorkspaceActions.listTabs(spaceId);
  },

  get_active_space: async () => {
    return WorkspaceActions.getActiveSpace();
  },

  switch_space: async (args) => {
    const spaceId = args.spaceId as string;
    if (!spaceId) return { error: 'spaceId required' };
    await WorkspaceActions.switchSpace(spaceId);
    return { success: true };
  },

  create_space: async (args) => {
    const name = args.name as string;
    if (!name) return { error: 'name required' };
    return WorkspaceActions.createSpace(name);
  },

  open_tab: async (args) => {
    const spaceId = args.spaceId as string;
    const type = args.type as string;
    const title = (args.title as string) || type;
    const url = args.url as string | undefined;
    if (!spaceId || !type) return { error: 'spaceId and type required' };
    return WorkspaceActions.openTab(spaceId, type, title, url ? { url } : undefined);
  },

  close_tab: async (args) => {
    const tabId = args.tabId as string;
    if (!tabId) return { error: 'tabId required' };
    await WorkspaceActions.closeTab(tabId);
    return { success: true };
  },

  switch_tab: async (args) => {
    const tabId = args.tabId as string;
    if (!tabId) return { error: 'tabId required' };
    await WorkspaceActions.switchTab(tabId);
    return { success: true };
  },
};

/**
 * Initialize the workspace tools bridge
 * Call this once when the app starts
 */
export function initWorkspaceToolsBridge() {
  // Listen for tool execution requests from main process
  const cleanup = window.electron.on('workspace-tools:request', (request: unknown) => {
    void (async () => {
    const { requestId, toolName, args } = request as {
      requestId: string;
      toolName: string;
      args: Record<string, unknown>;
    };

    try {
      const implementation = toolImplementations[toolName];
      if (!implementation) {
        throw new Error(`Unknown tool: ${toolName}`);
      }

      const result = await implementation(args);

      // Send response back to main
      window.electron.send('workspace-tools:response', {
        requestId,
        success: true,
        result,
      });
    } catch (error) {
      window.electron.send('workspace-tools:response', {
        requestId,
        success: false,
        error: error instanceof Error ? error.message : 'Tool execution failed',
      });
    }
    })();
  });

  return cleanup;
}

// Export tool names for documentation
export const availableTools = Object.keys(toolImplementations);
