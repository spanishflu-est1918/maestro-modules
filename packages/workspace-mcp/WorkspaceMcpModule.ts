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
      handler: async () => {
        const activeSpace = await WorkspaceActions.getActiveSpace();
        if (!activeSpace) {
          return {
            content: [{ type: 'text' as const, text: JSON.stringify({ error: 'No active space' }) }],
            isError: true,
          };
        }
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(activeSpace, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'switch_space',
      description: 'Switch to a different space by its ID.',
      inputSchema: z.object({
        spaceId: z.string().describe('The ID of the space to switch to'),
      }),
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
      handler: async (args) => {
        const note = await WorkspaceActions.getNote(args.noteId);
        if (!note) {
          return {
            content: [{ type: 'text' as const, text: JSON.stringify({ error: 'Note not found' }) }],
            isError: true,
          };
        }
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(note, null, 2) }],
        };
      },
    });

    this.registerMcpTool({
      name: 'search_notes',
      description: 'Search notes by title or content.',
      inputSchema: z.object({
        query: z.string().describe('Search query'),
        spaceId: z.string().optional().describe('Limit search to a specific space'),
      }),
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

    console.log('[WorkspaceMcpModule] Loaded - workspace MCP tools registered');
  }

  onunload(): void {
    console.log('[WorkspaceMcpModule] Unloaded');
  }
}
