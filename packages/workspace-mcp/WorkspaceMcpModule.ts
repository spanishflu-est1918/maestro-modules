/**
 * Workspace MCP Module
 *
 * Exposes all core workspace actions as MCP tools for AI assistants.
 * Uses the shared workspace-actions library to avoid duplication.
 *
 * This module registers tools for:
 * - Space management (list, create, switch, archive)
 * - Tab management (list, open, close, switch)
 * - Task management (list, create, toggle, archive)
 * - Note management (list, create, read, update, search)
 *
 * Each module can also register its own MCP tools in its onload().
 */

import { z } from 'zod';
import { MaestroModule } from '@/lib/maestro-sdk/MaestroModule';
import * as WorkspaceActions from '@/lib/workspace-actions';
import { mcpErrors, mcpSuccess } from '@/lib/mcp/types';

export default class WorkspaceMcpModule extends MaestroModule {
  async onload(): Promise<void> {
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
          .enum(['terminal', 'browser', 'notes'])
          .describe('Type of tab to open'),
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
    // TASK TOOLS (Workspace Tasks - simple per-space todos)
    // ─────────────────────────────────────────────────────────────────

    this.registerMcpTool({
      name: 'list_tasks',
      description:
        'List tasks for a space. Returns both active and optionally archived tasks.',
      inputSchema: z.object({
        spaceId: z.string().describe('Space ID to get tasks for'),
        includeArchived: z.boolean().optional().describe('Include archived tasks'),
      }),
      annotations: { readOnlyHint: true },
      handler: async (args) => {
        const result = await WorkspaceActions.listTasks(args.spaceId, args.includeArchived);
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'create_task',
      description: 'Create a new task in a space.',
      inputSchema: z.object({
        spaceId: z.string().describe('Space ID to create the task in'),
        content: z.string().describe('Task content/description'),
      }),
      handler: async (args) => {
        const task = await WorkspaceActions.createTask(args.spaceId, args.content);
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({ success: true, taskId: task.id, content: task.content }),
            },
          ],
        };
      },
    });

    this.registerMcpTool({
      name: 'toggle_task',
      description: 'Toggle a task between completed and incomplete.',
      inputSchema: z.object({
        taskId: z.string().describe('The ID of the task to toggle'),
      }),
      annotations: { idempotentHint: true },
      handler: async (args) => {
        const result = await WorkspaceActions.toggleTask(args.taskId);
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                success: true,
                taskId: args.taskId,
                completed: result.completed,
              }),
            },
          ],
        };
      },
    });

    this.registerMcpTool({
      name: 'archive_completed_tasks',
      description: 'Archive all completed tasks in a space.',
      inputSchema: z.object({
        spaceId: z.string().describe('Space ID to archive completed tasks in'),
      }),
      annotations: { destructiveHint: true },
      handler: async (args) => {
        await WorkspaceActions.archiveCompletedTasks(args.spaceId);
        return {
          content: [{ type: 'text' as const, text: `Archived completed tasks in space: ${args.spaceId}` }],
        };
      },
    });

    // ─────────────────────────────────────────────────────────────────
    // NOTE TOOLS
    // ─────────────────────────────────────────────────────────────────

    this.registerMcpTool({
      name: 'list_notes',
      description: 'List all notes in a space.',
      inputSchema: z.object({
        spaceId: z.string().describe('Space ID to get notes for'),
      }),
      annotations: { readOnlyHint: true },
      handler: async (args) => {
        const notes = await WorkspaceActions.listNotes(args.spaceId);
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(notes, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'get_note',
      description: 'Get the full content of a note by ID.',
      inputSchema: z.object({
        noteId: z.string().describe('The ID of the note to retrieve'),
      }),
      annotations: { readOnlyHint: true },
      handler: async (args) => {
        const note = await WorkspaceActions.getNote(args.noteId);
        if (!note) {
          return mcpErrors.noteNotFound(args.noteId);
        }
        return mcpSuccess(note);
      },
    });

    this.registerMcpTool({
      name: 'search_notes',
      description: 'Search notes by title or content.',
      inputSchema: z.object({
        query: z.string().describe('Search query'),
        spaceId: z.string().optional().describe('Limit search to a specific space'),
      }),
      annotations: { readOnlyHint: true },
      handler: async (args) => {
        const matches = await WorkspaceActions.searchNotes(args.query, args.spaceId);
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(matches, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'create_note',
      description: 'Create a new note in a space.',
      inputSchema: z.object({
        spaceId: z.string().describe('Space ID to create the note in'),
        title: z.string().describe('Title for the note'),
        content: z.string().optional().describe('Initial content (markdown)'),
      }),
      handler: async (args) => {
        const note = await WorkspaceActions.createNote(args.spaceId, args.title, args.content);
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({ success: true, noteId: note.id, title: note.title }),
            },
          ],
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
        'Set workspace view mode(s). viewMode controls main layout (timeline/app/split), contentViewMode toggles notes/tabs panel, tabsViewMode controls grid/list display.',
      inputSchema: z.object({
        viewMode: z
          .enum(['timeline', 'app', 'split'])
          .optional()
          .describe('Main layout: timeline (timeline only), app (content only), split (both)'),
        contentViewMode: z
          .enum(['notes', 'tabs'])
          .optional()
          .describe('Content panel: notes or tabs view'),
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
    // AGENT MONITORING TOOLS
    // ─────────────────────────────────────────────────────────────────

    this.registerMcpTool({
      name: 'list_agent_sessions',
      description:
        'List AI agent sessions (Claude Code, Cursor, Codex, Gemini). Returns active and recent sessions with their status, project, and activity stats.',
      inputSchema: z.object({
        status: z
          .enum(['active', 'idle', 'needs_input', 'paused'])
          .optional()
          .describe('Filter by session status'),
        limit: z.number().optional().describe('Max number of sessions to return (default: all)'),
      }),
      annotations: { readOnlyHint: true },
      handler: async (args) => {
        const sessions = await WorkspaceActions.listAgentSessions(args);
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(sessions, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'get_agent_session',
      description:
        'Get detailed information about a specific agent session including timing, token usage, and cost.',
      inputSchema: z.object({
        sessionId: z.string().describe('The ID of the agent session'),
      }),
      annotations: { readOnlyHint: true },
      handler: async (args) => {
        const session = await WorkspaceActions.getAgentSession(args.sessionId);
        if (!session) {
          return mcpErrors.sessionNotFound(args.sessionId);
        }
        return mcpSuccess(session);
      },
    });

    this.registerMcpTool({
      name: 'get_agents_for_space',
      description:
        'Get all agent sessions associated with a specific space (via connected repository).',
      inputSchema: z.object({
        spaceId: z.string().describe('The ID of the space'),
      }),
      annotations: { readOnlyHint: true },
      handler: async (args) => {
        const sessions = await WorkspaceActions.getAgentsForSpace(args.spaceId);
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(sessions, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'get_agent_activity',
      description:
        'Get recent activity (messages, tool uses, etc.) from an agent session.',
      inputSchema: z.object({
        sessionId: z.string().describe('The ID of the agent session'),
        limit: z.number().optional().describe('Max number of activities to return (default: 50)'),
      }),
      annotations: { readOnlyHint: true },
      handler: async (args) => {
        const result = await WorkspaceActions.getAgentActivity(args.sessionId, { limit: args.limit });
        if (!result) {
          return mcpErrors.sessionNotFound(args.sessionId);
        }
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
          const result = await WorkspaceActions.reorderSpace(args.spaceId, args.newPosition);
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

    console.log('[WorkspaceMcpModule] Loaded - workspace MCP tools registered');
  }

  onunload(): void {
    console.log('[WorkspaceMcpModule] Unloaded');
  }
}
