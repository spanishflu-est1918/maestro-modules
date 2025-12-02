/**
 * Activity Parser
 *
 * Parses JSONL lines from Claude Code and other agents into AgentActivity objects.
 * Each line in the JSONL file represents a conversation turn or event.
 */

import { basename } from 'path';
import { randomUUID } from 'crypto';
import type { AgentType, AgentActivity } from '../../../../shared/types';

// ============================================
// CLAUDE CODE JSONL TYPES
// ============================================

interface ClaudeCodeToolUse {
  type: 'tool_use';
  id: string;
  name: string;
  input: Record<string, unknown>;
}

interface ClaudeCodeTextContent {
  type: 'text';
  text: string;
}

interface ClaudeCodeThinkingContent {
  type: 'thinking';
  thinking: string;
}

type ClaudeCodeContent = ClaudeCodeToolUse | ClaudeCodeTextContent | ClaudeCodeThinkingContent | string;

interface ClaudeCodeMessage {
  role: 'user' | 'assistant';
  content: ClaudeCodeContent[] | string;
}

interface ClaudeCodeEntry {
  type: 'user' | 'assistant' | 'result' | 'system';
  timestamp: string;
  sessionId: string;
  message?: ClaudeCodeMessage;
  result?: {
    tool_use_id: string;
    content: unknown;
    is_error?: boolean;
  };
  cwd?: string;
}

// ============================================
// TOOL SUMMARIES
// ============================================

function getToolSummary(toolName: string, input: Record<string, unknown>): string {
  const filePath = (input.file_path || input.path || '') as string;
  const file = filePath ? basename(filePath) : '';

  switch (toolName.toLowerCase()) {
    case 'read':
    case 'read_file':
      return file ? `Reading ${file}` : 'Reading file';

    case 'write':
    case 'write_file':
    case 'create_file':
      return file ? `Creating ${file}` : 'Creating file';

    case 'edit':
    case 'edit_file':
    case 'str_replace_editor':
      return file ? `Editing ${file}` : 'Editing file';

    case 'bash':
    case 'execute_command':
    case 'run_terminal_cmd': {
      const cmd = (input.command || '') as string;
      const shortCmd = cmd.split(' ')[0] || 'command';
      return `Running ${shortCmd}`;
    }

    case 'search':
    case 'grep':
    case 'codebase_search':
      return 'Searching codebase';

    case 'list_dir':
    case 'listdir':
    case 'list_directory':
      return 'Listing directory';

    case 'glob':
    case 'glob_file_search':
      return 'Finding files';

    case 'web_search':
      return 'Searching web';

    case 'browser_navigate':
    case 'browser_snapshot':
    case 'browser_click':
      return 'Using browser';

    default:
      return `Using ${toolName}`;
  }
}

// ============================================
// PARSE FUNCTION
// ============================================

/**
 * Parse a single JSONL line into an AgentActivity
 */
export function parseClaudeCodeLine(
  line: string,
  sessionId: string
): AgentActivity | AgentActivity[] | null {
  try {
    const entry = JSON.parse(line) as ClaudeCodeEntry;
    const timestamp = entry.timestamp || new Date().toISOString();
    const baseActivity = { sessionId, timestamp };

    switch (entry.type) {
      case 'user': {
        // User message
        const content = extractTextContent(entry.message?.content);
        if (content) {
          return {
            ...baseActivity,
            id: randomUUID(),
            type: 'user_prompt',
            content,
          };
        }
        return null;
      }

      case 'assistant': {
        // Assistant can have multiple content blocks (text, thinking, tool_use)
        const activities: AgentActivity[] = [];
        const contents = entry.message?.content;

        if (!contents) return null;

        const contentArray = Array.isArray(contents) ? contents : [contents];

        for (const content of contentArray) {
          if (typeof content === 'string') {
            // Plain text response
            activities.push({
              ...baseActivity,
              id: randomUUID(),
              type: 'assistant_message',
              content,
            });
          } else if (content.type === 'text') {
            // Text block
            activities.push({
              ...baseActivity,
              id: randomUUID(),
              type: 'assistant_message',
              content: content.text,
            });
          } else if (content.type === 'thinking') {
            // Extended thinking
            activities.push({
              ...baseActivity,
              id: randomUUID(),
              type: 'assistant_thinking',
              content: content.thinking,
            });
          } else if (content.type === 'tool_use') {
            // Tool invocation
            activities.push({
              ...baseActivity,
              id: content.id || randomUUID(),
              type: 'tool_use',
              toolName: content.name,
              toolInput: content.input,
              summary: getToolSummary(content.name, content.input),
            });
          }
        }

        return activities.length === 1 ? activities[0] : activities.length > 0 ? activities : null;
      }

      case 'result': {
        // Tool result
        const result = entry.result;
        if (result) {
          return {
            ...baseActivity,
            id: randomUUID(),
            type: 'tool_result',
            toolName: '', // Will need to be matched by tool_use_id
            output: result.content,
            success: !result.is_error,
            error: result.is_error ? String(result.content) : undefined,
          };
        }
        return null;
      }

      default:
        return null;
    }
  } catch {
    return null;
  }
}

/**
 * Parse multiple JSONL lines
 */
export function parseClaudeCodeLines(
  lines: string[],
  sessionId: string
): AgentActivity[] {
  const activities: AgentActivity[] = [];

  for (const line of lines) {
    if (!line.trim()) continue;

    const result = parseClaudeCodeLine(line, sessionId);
    if (result) {
      if (Array.isArray(result)) {
        activities.push(...result);
      } else {
        activities.push(result);
      }
    }
  }

  return activities;
}

/**
 * Parse activities based on agent type
 */
export function parseActivities(
  agentType: AgentType,
  content: string,
  sessionId: string
): AgentActivity[] {
  const lines = content.split('\n').filter((l) => l.trim());

  switch (agentType) {
    case 'claude-code':
      return parseClaudeCodeLines(lines, sessionId);

    case 'codex':
      // TODO: Add Codex parser
      return [];

    case 'gemini':
      // TODO: Add Gemini parser
      return [];

    default:
      return [];
  }
}

// ============================================
// HELPERS
// ============================================

function extractTextContent(content: ClaudeCodeContent[] | string | undefined): string {
  if (!content) return '';
  if (typeof content === 'string') return content;

  const textParts: string[] = [];
  for (const c of content) {
    if (typeof c === 'string') {
      textParts.push(c);
    } else if (c.type === 'text') {
      textParts.push(c.text);
    }
  }

  return textParts.join('\n');
}

