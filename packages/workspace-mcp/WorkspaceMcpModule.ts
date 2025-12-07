/**
 * Workspace MCP Module
 *
 * Exposes CORE workspace actions as MCP tools for AI assistants.
 * Uses the shared workspace-actions library to avoid duplication.
 *
 * This module registers tools for:
 * - Space management (list, create, switch, archive)
 * - Tab management (list, open, close, switch)
 * - Navigation (current location, view modes)
 * - Command execution (list, execute)
 *
 * Module-specific tools (notes, tasks, agents) should be registered
 * by those modules in their own onload() methods.
 */

import { z } from 'zod';
import { MaestroModule } from '@/lib/maestro-sdk/MaestroModule';
import * as WorkspaceActions from '@/lib/workspace-actions';
import { mcpErrors, mcpSuccess } from '@/lib/mcp/types';

export default class WorkspaceMcpModule extends MaestroModule {
  onload(): void {
    // ─────────────────────────────────────────────────────────────────
    // SPACE TOOLS
    // ─────────────────────────────────────────────────────────────────

    this.registerMcpTool({
      name: 'list_spaces',
      description:
        'List all spaces (workspaces) in Maestro. Returns space IDs, names, active status, and tab counts.',
      inputSchema: z.object({
        includeArchived: z.boolean().optional().describe('Include archived spaces'),
      }),
      annotations: { readOnlyHint: true },
      handler: async (args) => {
        const spaces = await WorkspaceActions.listSpaces(args.includeArchived);
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(spaces, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'get_active_space',
      description:
        'Get details about the currently active space, including its tabs and settings.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
      handler: async () => {
        const activeSpace = await WorkspaceActions.getActiveSpace();
        if (!activeSpace) {
          return mcpErrors.noActiveSpace();
        }
        return mcpSuccess(activeSpace);
      },
    });

    this.registerMcpTool({
      name: 'switch_space',
      description: 'Switch to a different space by its ID.',
      inputSchema: z.object({
        spaceId: z.string().describe('The ID of the space to switch to'),
      }),
      annotations: { idempotentHint: true },
      handler: async (args) => {
        await WorkspaceActions.switchSpace(args.spaceId);
        return {
          content: [{ type: 'text' as const, text: `Switched to space: ${args.spaceId}` }],
        };
      },
    });

    this.registerMcpTool({
      name: 'create_space',
      description: 'Create a new space (workspace).',
      inputSchema: z.object({
        name: z.string().describe('Name for the new space'),
      }),
      handler: async (args) => {
        const newSpace = await WorkspaceActions.createSpace(args.name);
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({ success: true, spaceId: newSpace.id, name: newSpace.name }),
            },
          ],
        };
      },
    });

    // ─────────────────────────────────────────────────────────────────
    // TAB TOOLS
    // ─────────────────────────────────────────────────────────────────

    this.registerMcpTool({
      name: 'list_tabs',
      description: 'List all tabs in a space or all spaces.',
      inputSchema: z.object({
        spaceId: z.string().optional().describe('Filter by space ID (omit for all tabs)'),
      }),
      annotations: { readOnlyHint: true },
      handler: async (args) => {
        const tabs = await WorkspaceActions.listTabs(args.spaceId);
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(tabs, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'open_tab',
      description: 'Open a new tab in a space.',
      inputSchema: z.object({
        spaceId: z.string().describe('Space ID to open the tab in'),
        type: z
          .string()
          .describe('Type of tab to open (e.g., terminal, browser, or module ID like notes, tasks)'),
        title: z.string().optional().describe('Title for the tab'),
        url: z.string().optional().describe('URL for browser tabs'),
      }),
      handler: async (args) => {
        const tab = await WorkspaceActions.openTab(
          args.spaceId,
          args.type,
          args.title || args.type,
          args.url ? { url: args.url } : undefined
        );
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({ success: true, tabId: tab.id, title: tab.title }),
            },
          ],
        };
      },
    });

    this.registerMcpTool({
      name: 'close_tab',
      description: 'Close a tab by its ID.',
      inputSchema: z.object({
        tabId: z.string().describe('The ID of the tab to close'),
      }),
      annotations: { destructiveHint: true },
      handler: async (args) => {
        await WorkspaceActions.closeTab(args.tabId);
        return {
          content: [{ type: 'text' as const, text: `Closed tab: ${args.tabId}` }],
        };
      },
    });

    this.registerMcpTool({
      name: 'switch_tab',
      description: 'Switch to a different tab by its ID.',
      inputSchema: z.object({
        tabId: z.string().describe('The ID of the tab to switch to'),
      }),
      annotations: { idempotentHint: true },
      handler: async (args) => {
        await WorkspaceActions.switchTab(args.tabId);
        return {
          content: [{ type: 'text' as const, text: `Switched to tab: ${args.tabId}` }],
        };
      },
    });

    // ─────────────────────────────────────────────────────────────────
    // WORKSPACE SUMMARY RESOURCE
    // ─────────────────────────────────────────────────────────────────

    this.registerMcpResource({
      uri: 'maestro://workspace/summary',
      name: 'Workspace Summary',
      description:
        'Overview of the entire Maestro workspace including all spaces, tabs, and active state.',
      mimeType: 'application/json',
      handler: async () => {
        const summary = await WorkspaceActions.getWorkspaceSummary();
        return {
          contents: [
            {
              uri: 'maestro://workspace/summary',
              mimeType: 'application/json',
              text: JSON.stringify(summary, null, 2),
            },
          ],
        };
      },
    });

    this.registerMcpResource({
      uri: 'maestro://workspace/active-tab',
      name: 'Active Tab',
      description: 'Information about the currently active tab.',
      mimeType: 'application/json',
      handler: async () => {
        const activeTab = await WorkspaceActions.getActiveTab();
        return {
          contents: [
            {
              uri: 'maestro://workspace/active-tab',
              mimeType: 'application/json',
              text: JSON.stringify(activeTab || { error: 'No active tab' }, null, 2),
            },
          ],
        };
      },
    });

    // ─────────────────────────────────────────────────────────────────
    // NAVIGATION TOOLS
    // ─────────────────────────────────────────────────────────────────

    this.registerMcpTool({
      name: 'get_current_location',
      description:
        'Get the current navigation state: active space, tab, and view modes. Use this to understand where the user is in the workspace.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
      handler: async () => {
        const location = await WorkspaceActions.getCurrentLocation();
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(location, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'navigate_to',
      description:
        'Navigate to a specific space and/or tab. Can switch space only, tab only, or both.',
      inputSchema: z.object({
        spaceId: z.string().optional().describe('Space ID to navigate to'),
        tabId: z.string().optional().describe('Tab ID to navigate to'),
      }),
      annotations: { idempotentHint: true },
      handler: async (args) => {
        if (!args.spaceId && !args.tabId) {
          return mcpErrors.invalidInput(
            'Must provide spaceId or tabId',
            'Provide at least one of: spaceId to switch space, tabId to switch tab'
          );
        }
        const result = await WorkspaceActions.navigateTo(args);
        return mcpSuccess(result);
      },
    });

    this.registerMcpTool({
      name: 'navigate_up',
      description:
        'Navigate up to the parent container. If a tab is active, deselects it to show the space overview.',
      inputSchema: z.object({}),
      annotations: { idempotentHint: true },
      handler: async () => {
        const result = await WorkspaceActions.navigateUp();
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'set_view_mode',
      description:
        'Set workspace view mode(s). viewMode controls main layout (timeline/app/split), contentViewMode sets content panel (tabs or module ID), tabsViewMode controls grid/list display.',
      inputSchema: z.object({
        viewMode: z
          .enum(['timeline', 'app', 'split'])
          .optional()
          .describe('Main layout: timeline (timeline only), app (content only), split (both)'),
        contentViewMode: z
          .string()
          .optional()
          .describe('Content panel mode (e.g., tabs, or module ID like notes)'),
        tabsViewMode: z
          .enum(['grid', 'list'])
          .optional()
          .describe('Tabs display: grid or list layout'),
      }),
      annotations: { idempotentHint: true },
      handler: async (args) => {
        if (!args.viewMode && !args.contentViewMode && !args.tabsViewMode) {
          return mcpErrors.invalidInput(
            'Must provide at least one view mode option',
            'Specify viewMode, contentViewMode, or tabsViewMode'
          );
        }
        const result = await WorkspaceActions.setViewMode(args);
        return mcpSuccess(result);
      },
    });

    // ─────────────────────────────────────────────────────────────────
    // COMMAND EXECUTION TOOLS
    // ─────────────────────────────────────────────────────────────────

    this.registerMcpTool({
      name: 'list_commands',
      description:
        'List all registered commands from modules. Commands can be executed via execute_command.',
      inputSchema: z.object({
        availableOnly: z.boolean().optional().describe('Only return commands that are currently available'),
      }),
      annotations: { readOnlyHint: true },
      handler: async (args) => {
        let commands = await WorkspaceActions.listCommands();
        if (args.availableOnly) {
          commands = commands.filter((c) => c.available);
        }
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(commands, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'execute_command',
      description:
        'Execute a registered command by its ID. Use list_commands to see available commands.',
      inputSchema: z.object({
        commandId: z.string().describe('The full command ID (e.g., "module-id:command-name")'),
      }),
      annotations: { requiresConfirmation: true },
      handler: async (args) => {
        const result = await WorkspaceActions.executeCommand(args.commandId);
        if (!result.success) {
          return mcpErrors.commandNotFound(args.commandId);
        }
        return mcpSuccess({ success: true, commandId: args.commandId });
      },
    });

    // ─────────────────────────────────────────────────────────────────
    // SPACE HIERARCHY TOOLS
    // ─────────────────────────────────────────────────────────────────

    this.registerMcpTool({
      name: 'get_space_tree',
      description:
        'Get a hierarchical view of all spaces with their tabs, showing the workspace structure.',
      inputSchema: z.object({
        includeArchived: z.boolean().optional().describe('Include archived (vaulted) spaces'),
      }),
      annotations: { readOnlyHint: true },
      handler: async (args) => {
        const tree = await WorkspaceActions.getSpaceTree(args);
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(tree, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'reorder_space',
      description:
        'Move a space to a new position in the space list.',
      inputSchema: z.object({
        spaceId: z.string().describe('The ID of the space to move'),
        newPosition: z.number().describe('The new position (0-indexed)'),
      }),
      annotations: { idempotentHint: true },
      handler: async (args) => {
        try {
          const result = await WorkspaceActions.reorderSpace(args.spaceId);
          return mcpSuccess(result);
        } catch (error) {
          return mcpErrors.spaceNotFound(args.spaceId);
        }
      },
    });

    this.registerMcpTool({
      name: 'archive_space',
      description:
        'Archive a space (move to vault). This closes all browser views, terminals, and agents in the space.',
      inputSchema: z.object({
        spaceId: z.string().describe('The ID of the space to archive'),
      }),
      annotations: { destructiveHint: true, requiresConfirmation: true },
      handler: async (args) => {
        const result = await WorkspaceActions.archiveSpace(args.spaceId);
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ ...result, spaceId: args.spaceId, action: 'archived' }) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'unarchive_space',
      description:
        'Unarchive a space (restore from vault).',
      inputSchema: z.object({
        spaceId: z.string().describe('The ID of the space to unarchive'),
      }),
      handler: async (args) => {
        const result = await WorkspaceActions.unarchiveSpace(args.spaceId);
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ ...result, spaceId: args.spaceId, action: 'unarchived' }) }],
        };
      },
    });

    console.debug('[WorkspaceMcpModule] Loaded - core workspace MCP tools registered');
  }

  onunload(): void {
    console.debug('[WorkspaceMcpModule] Unloaded');
  }
}
