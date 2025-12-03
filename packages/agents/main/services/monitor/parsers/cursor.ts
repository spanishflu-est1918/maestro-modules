// Agent Monitor - Cursor Session Parser
// Parses Cursor's SQLite database format for GUI Composer sessions

import type { AgentSessionStatus } from '../../../../shared/types';

// ============================================
// RAW CURSOR DATABASE TYPES
// ============================================

/**
 * Raw composerData entry from Cursor's cursorDiskKV table
 */
export interface CursorComposerData {
  _v?: number;
  composerId: string;
  status: 'none' | 'completed' | 'aborted';
  isAgentic: boolean;
  createdAt: number; // Unix timestamp ms
  lastUpdatedAt: number; // Unix timestamp ms
  text?: string; // User's prompt
  name?: string; // Session name
  generatingBubbleIds?: string[];
  context?: CursorContext;
  fullConversationHeadersOnly?: CursorBubbleHeader[];
}

export interface CursorContext {
  fileSelections?: Array<{
    uri?: {
      fsPath?: string;
      path?: string;
    };
  }>;
}

export interface CursorBubbleHeader {
  bubbleId: string;
  type: 1 | 2; // 1 = user, 2 = assistant
  serverBubbleId?: string;
}

/**
 * Raw bubble entry from Cursor's cursorDiskKV table
 */
export interface CursorBubbleData {
  _v?: number;
  bubbleId: string;
  type: 1 | 2;
  text?: string;
  toolFormerData?: CursorToolData;
  timingInfo?: {
    clientStartTime?: number;
    clientEndTime?: number;
  };
}

export interface CursorToolData {
  tool?: number;
  toolCallId?: string;
  name?: string; // e.g., 'edit_file', 'run_terminal_cmd', 'read_file'
  status?: 'loading' | 'completed' | 'cancelled' | 'error';
  rawArgs?: string; // JSON string
  params?: string; // JSON string with requireUserApproval
  userDecision?: 'accepted' | 'rejected' | null;
  result?: string; // JSON string with resultingWorkingDirectory
  additionalData?: {
    status?: string;
    sessionId?: string;
  };
}

// ============================================
// PARSED SESSION TYPES
// ============================================

export interface CursorSessionMeta {
  sessionId: string;
  projectPath: string;
  status: AgentSessionStatus;
  createdAt: string; // ISO timestamp
  lastUpdatedAt: string; // ISO timestamp
  prompt?: string;
  name?: string;
  isGenerating: boolean;
  bubbleCount: number;
}

export interface CursorToolCall {
  toolCallId: string;
  name: string;
  status: 'loading' | 'completed' | 'cancelled' | 'error';
  userDecision: 'accepted' | 'rejected' | 'pending';
  requiresApproval: boolean;
  workingDirectory?: string;
}

// ============================================
// PARSER FUNCTIONS
// ============================================

/**
 * Parse a composerData entry into session metadata
 */
export function parseCursorComposer(data: CursorComposerData): CursorSessionMeta | null {
  if (!data.composerId || !data.isAgentic) {
    return null;
  }

  // Validate timestamps - skip entries with invalid dates
  const createdAt = safeTimestamp(data.createdAt);
  const lastUpdatedAt = safeTimestamp(data.lastUpdatedAt);
  
  if (!createdAt || !lastUpdatedAt) {
    return null; // Skip entries with invalid timestamps
  }

  const projectPath = extractProjectPath(data.context);
  const status = mapComposerStatus(data);

  return {
    sessionId: data.composerId,
    projectPath,
    status,
    createdAt,
    lastUpdatedAt,
    prompt: data.text,
    name: data.name,
    isGenerating: (data.generatingBubbleIds?.length ?? 0) > 0,
    bubbleCount: data.fullConversationHeadersOnly?.length ?? 0,
  };
}

/**
 * Safely convert a timestamp to ISO string
 */
function safeTimestamp(ts: number | undefined | null): string | null {
  if (ts === undefined || ts === null || !Number.isFinite(ts)) {
    return null;
  }
  try {
    const date = new Date(ts);
    if (isNaN(date.getTime())) {
      return null;
    }
    return date.toISOString();
  } catch {
    return null;
  }
}

/**
 * Parse a bubble entry to extract tool call information
 */
export function parseCursorBubble(data: CursorBubbleData): CursorToolCall | null {
  if (!data.toolFormerData?.name) {
    return null;
  }

  const tool = data.toolFormerData;
  const requiresApproval = checkRequiresApproval(tool);
  const workingDirectory = extractWorkingDirectory(tool);

  return {
    toolCallId: tool.toolCallId ?? data.bubbleId ?? '',
    name: tool.name ?? 'unknown',
    status: tool.status || 'loading',
    userDecision: tool.userDecision ?? 'pending',
    requiresApproval,
    workingDirectory,
  };
}

/**
 * Extract project path from context.fileSelections or tool call arguments
 */
export function extractProjectPath(context?: CursorContext, bubbles?: CursorBubbleData[]): string {
  // First try fileSelections
  if (context?.fileSelections?.length) {
    const firstFile = context.fileSelections[0];
    const filePath = firstFile.uri?.fsPath || firstFile.uri?.path || '';
    if (filePath) {
      return extractProjectFromFilePath(filePath);
    }
  }

  // Fallback: check tool call arguments for file paths
  if (bubbles?.length) {
    for (const bubble of bubbles) {
      if (bubble.toolFormerData?.rawArgs) {
        try {
          const args = JSON.parse(bubble.toolFormerData.rawArgs) as { target_file?: string; file_path?: string; path?: string };
          const filePath = args.target_file || args.file_path || args.path;
          if (filePath && typeof filePath === 'string' && filePath.startsWith('/')) {
            return extractProjectFromFilePath(filePath);
          }
        } catch {
          // Skip malformed args
        }
      }
    }
  }

  return ''; // Fallback to empty string instead of undefined
}

/**
 * Extract project root from a file path
 */
function extractProjectFromFilePath(filePath: string): string {
  if (!filePath) return '';

  const parts = filePath.split('/');
  
  // Walk up looking for common project roots
  for (let i = parts.length - 1; i >= 0; i--) {
    const segment = parts[i];
    // Skip common non-project directories
    if (['src', 'lib', 'components', 'pages', 'node_modules', 'dist', 'build', 'docs', 'services'].includes(segment)) {
      continue;
    }
    // Return path up to this point if it looks like a project root
    if (parts[i - 1] === 'www' || parts[i - 1] === 'Documents' || parts[i - 1] === 'projects' || parts[i - 1] === '@roadie') {
      return parts.slice(0, i + 1).join('/');
    }
  }

  // Fallback: return parent directory of the file
  return parts.slice(0, -1).join('/');
}

/**
 * Detect if any bubbles indicate the session needs user input
 */
export function detectNeedsInput(bubbles: CursorBubbleData[]): boolean {
  for (const bubble of bubbles) {
    if (!bubble.toolFormerData) continue;
    
    const tool = bubble.toolFormerData;
    
    // Tool is loading and requires approval but no decision yet
    if (
      tool.status === 'loading' &&
      checkRequiresApproval(tool) &&
      !tool.userDecision
    ) {
      return true;
    }
  }
  
  return false;
}

/**
 * Get the last action description from bubbles
 */
export function extractLastAction(bubbles: CursorBubbleData[]): string | undefined {
  // Look at bubbles in reverse order to find the most recent action
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const bubble = bubbles[i];
    
    if (bubble.toolFormerData?.name) {
      const toolName = bubble.toolFormerData.name;
      const status = bubble.toolFormerData.status;
      
      // Map tool names to human-readable actions
      const actionMap: Record<string, string> = {
        edit_file: 'Editing file',
        read_file: 'Reading file',
        write: 'Writing file',
        run_terminal_cmd: 'Running command',
        codebase_search: 'Searching codebase',
        grep_search: 'Searching with grep',
        grep: 'Searching with grep',
        list_dir: 'Listing directory',
        file_search: 'Searching files',
        web_search: 'Searching web',
        delete_file: 'Deleting file',
        search_replace: 'Find and replace',
        glob_file_search: 'Finding files',
        read_lints: 'Checking lints',
        create_plan: 'Creating plan',
        todo_write: 'Updating todos',
        ask_question: 'Waiting for input',
      };
      
      const action = actionMap[toolName] || `Using ${toolName}`;
      
      if (status === 'loading') {
        return action + '...';
      }
      return action;
    }
    
    // Check for text responses
    if (bubble.type === 2 && bubble.text) {
      const text = bubble.text.slice(0, 50);
      return text + (bubble.text.length > 50 ? '...' : '');
    }
  }
  
  return undefined;
}

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Map Cursor composer status to AgentSessionStatus
 * Returns base status - watcher will refine based on activity
 */
function mapComposerStatus(data: CursorComposerData): AgentSessionStatus {
  if (data.status === 'completed') {
    return 'ended';
  }
  // Default to active - watcher will check recency and may change to idle
  return 'active';
}

/**
 * Check if any bubbles indicate the session is actively running
 * This overrides composer.status when there's active tool execution
 */
export function hasActiveBubbles(bubbles: CursorBubbleData[]): boolean {
  for (const bubble of bubbles) {
    if (bubble.toolFormerData?.status === 'loading') {
      return true;
    }
  }
  return false;
}

/**
 * Check if a tool requires user approval
 */
function checkRequiresApproval(tool: CursorToolData): boolean {
  if (!tool.params) {
    // Some tools always require approval
    const alwaysApprove = ['run_terminal_cmd', 'edit_file', 'write', 'delete_file'];
    return alwaysApprove.includes(tool.name || '');
  }
  
  try {
    const params = JSON.parse(tool.params) as { requireUserApproval?: boolean };
    return params.requireUserApproval === true;
  } catch {
    return false;
  }
}

/**
 * Extract working directory from tool result
 */
function extractWorkingDirectory(tool: CursorToolData): string | undefined {
  if (!tool.result) {
    return undefined;
  }
  
  try {
    const result = JSON.parse(tool.result) as { resultingWorkingDirectory?: string };
    return result.resultingWorkingDirectory;
  } catch {
    return undefined;
  }
}

