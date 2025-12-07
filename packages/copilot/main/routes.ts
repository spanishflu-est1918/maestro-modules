/**
 * Copilot Module - API Routes
 *
 * Provides AI chat functionality using either:
 * - Claude Code provider (uses local CLI, no API key needed)
 * - OpenRouter (requires API key from client)
 *
 * Both providers have access to Maestro workspace tools:
 * - get_workspace_summary: Get all spaces and their tabs
 * - get_active_tab: Get the currently focused tab/note
 * - search_notes: Search through notes by query
 * - list_spaces: List all spaces with tab counts
 * - get_note: Get a specific note by ID
 *
 * Streams responses compatible with Vercel AI SDK v6 useChat hook.
 */

import { Hono } from 'hono';
import { streamText, convertToModelMessages, stepCountIs, type UIMessage } from 'ai';
import { createClaudeCode } from 'ai-sdk-provider-claude-code';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import { execSync } from 'child_process';
import { getPassword } from '@/services/secure-store';

/** Key used to store OpenRouter API key in the secure store */
const OPENROUTER_KEY = 'openrouter_api_key';

interface ChatBody {
  provider?: 'claude-code' | 'openrouter';
  model?: 'opus' | 'sonnet' | 'haiku';
  openRouterModel?: string;
  messages?: UIMessage[];
  body?: ChatBody;
}

/**
 * Find the Claude CLI executable path
 * Tries common locations and falls back to PATH lookup
 */
function findClaudePath(): string {
  const HOME = process.env.HOME || '';

  // Common installation paths - check these first since PATH may not be available in Electron
  const commonPaths = [
    `${HOME}/.volta/bin/claude`, // Volta shim
    '/usr/local/bin/claude',
    '/opt/homebrew/bin/claude',
    `${HOME}/.local/bin/claude`,
    `${HOME}/.nvm/current/bin/claude`, // NVM current symlink
  ];

  for (const p of commonPaths) {
    try {
      execSync(`test -x "${p}"`, { encoding: 'utf-8' });
      console.debug('[Copilot] Found Claude CLI at:', p);
      return p;
    } catch {
      // Path doesn't exist or isn't executable
    }
  }

  // Try to find claude in PATH using which/where
  try {
    const foundPath = execSync('which claude', { encoding: 'utf-8' }).trim();
    if (foundPath) {
      console.debug('[Copilot] Found Claude CLI via which:', foundPath);
      return foundPath;
    }
  } catch {
    // which failed
  }

  // Default - hope it's in PATH
  console.warn('[Copilot] Could not find Claude CLI, falling back to "claude"');
  return 'claude';
}

// Cache the claude path
let cachedClaudePath: string | null = null;
function getClaudePath(): string {
  if (!cachedClaudePath) {
    cachedClaudePath = findClaudePath();
  }
  return cachedClaudePath;
}

// Create Claude Code provider with the correct path
function getClaudeCodeProvider() {
  return createClaudeCode({
    defaultSettings: {
      pathToClaudeCodeExecutable: getClaudePath(),
    },
  });
}

export const copilotRouter = new Hono();

/**
 * Maestro workspace tools - available to all AI providers
 * These execute via IPC bridge to access renderer-side stores
 *
 * TODO: Temporarily commented out due to AI SDK v6 tool() type compatibility issues
 * Needs proper type definitions or SDK update
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
const workspaceTools = {} as any;

/* TEMPORARILY DISABLED - AI SDK v6 compatibility issues
const workspaceTools = {
  get_workspace_summary:
    tool(
      {
      description: 'Get a summary of all Maestro spaces and their open tabs. Use this to understand what the user is working on.',
      parameters: z.object({}),
      execute: async () => {
        const result = await executeWorkspaceTool('get_workspace_summary');
        return result;
      },
    }),

  get_active_tab:
    tool(
      {
      description: 'Get information about the currently focused tab or note, including content for notes.',
      parameters: z.object({}),
      execute: async () => {
        const result = await executeWorkspaceTool('get_active_tab');
        return result;
      },
    }),

  search_notes:
    tool(
      {
      description: 'Search through the user\'s notes by query string. Returns matching notes with snippets.',
      parameters: z.object({
        query: z.string().describe('The search query to find in note titles and content'),
      }),
      execute: async ({ query }: { query: string }) => {
        const result = await executeWorkspaceTool('search_notes', { query });
        return result;
      },
    }),

  list_spaces:
    tool(
      {
      description: 'List all Maestro spaces with their names and tab counts.',
      parameters: z.object({}),
      execute: async () => {
        const result = await executeWorkspaceTool('list_spaces');
        return result;
      },
    }),

  get_note:
    tool(
      {
      description: 'Get the full content of a specific note by its ID.',
      parameters: z.object({
        noteId: z.string().describe('The ID of the note to retrieve'),
      }),
      execute: async ({ noteId }: { noteId: string }) => {
        const result = await executeWorkspaceTool('get_note', { noteId });
        return result;
      },
    }),
} as any;
*/

copilotRouter.post('/chat', async (c) => {
  try {
    const body = await c.req.json<ChatBody>();
    const bodyPayload = body.body || {};

    // Accept provider/config from either:
    // - Explicit headers (renderer can force routing)
    // - Top-level JSON body
    // - Nested `body` payload (AI SDK's `body` option)
    const provider = (c.req.header('x-copilot-provider') ??
      bodyPayload.provider ??
      body.provider ??
      'claude-code') as 'claude-code' | 'openrouter';

    const model = bodyPayload.model ?? body.model ?? 'sonnet';

    const openRouterModel =
      bodyPayload.openRouterModel ??
      body.openRouterModel ??
      c.req.header('x-openrouter-model') ??
      'anthropic/claude-3.5-sonnet';
    const messages = body.messages ?? bodyPayload.messages;

    // Resolve OpenRouter key strictly from secure store
    const openRouterKey = await getPassword(OPENROUTER_KEY);

    console.debug('[Copilot] Request received:', {
      provider,
      model,
      messageCount: messages?.length,
      hasOpenRouterKey: Boolean(openRouterKey),
    });

    let result;

    if (provider === 'openrouter') {
      // OpenRouter provider with workspace tools
      if (!openRouterKey) {
        return c.json({ error: 'OpenRouter API key is required' }, 400);
      }

      const openrouter = createOpenRouter({
        apiKey: openRouterKey,
      });

      result = streamText({
        model: openrouter.chat(openRouterModel),
        messages: convertToModelMessages(messages as UIMessage[]),
        tools: workspaceTools,
        stopWhen: stepCountIs(5), // Allow multi-step tool use
      });
    } else {
      // Claude Code provider with workspace tools
      // Note: Claude Code also has its own built-in tools (Read, Write, Bash, etc.)
      const claudePath = getClaudePath();
      console.debug('[Copilot] Using Claude CLI at:', claudePath);

      const claudeCode = getClaudeCodeProvider();
      result = streamText({
        model: claudeCode(model) as Parameters<typeof streamText>[0]['model'],
        messages: convertToModelMessages(messages as UIMessage[]),
        tools: workspaceTools,
        stopWhen: stepCountIs(5),
      });
    }

    // Return streaming response in AI SDK v6 format
    return result.toUIMessageStreamResponse();
  } catch (error) {
    console.error('[Copilot] Error:', error);

    // Extract more details from the error
    const errorMessage = error instanceof Error ? error.message : 'Chat failed';
    const errorData =
      error instanceof Error && 'data' in error
        ? (error as Error & { data?: unknown }).data
        : undefined;

    console.error('[Copilot] Error details:', { message: errorMessage, data: errorData });

    return c.json({ error: errorMessage }, 500);
  }
});
