// Agent Monitor - Claude Code Session Extractor
// Extracts session metadata from Claude Code JSONL files

import { normalize, isAbsolute } from 'path';

// ============================================
// RAW CLAUDE CODE JSONL TYPES (minimal)
// ============================================

interface ClaudeCodeMessage {
  type: 'user' | 'assistant' | 'system';
  timestamp: string;
  sessionId: string;
  cwd?: string;
}

// ============================================
// SESSION EXTRACTION
// ============================================

export interface ClaudeCodeSessionMeta {
  sessionId: string;
  projectPath: string;
  cwd: string;
  startedAt: string;
}

export function extractClaudeCodeSessionMeta(
  firstLines: string[],
  filePath: string
): ClaudeCodeSessionMeta | null {
  let sessionId: string | null = null;
  let projectPath = '';
  let cwd = '';
  let startedAt = '';

  for (const line of firstLines) {
    try {
      const parsed = JSON.parse(line) as ClaudeCodeMessage;
      if (parsed.sessionId && !sessionId) {
        sessionId = parsed.sessionId;
        startedAt = parsed.timestamp;
        cwd = parsed.cwd || '';

        // Decode project path from file path
        // ~/.claude/projects/-Users-gorka-project/session.jsonl
        const pathParts = filePath.split('/');
        const projectsIndex = pathParts.indexOf('projects');

        projectPath = parsed.cwd || '';

        if (projectsIndex !== -1 && projectsIndex + 1 < pathParts.length) {
          const encodedPath = pathParts[projectsIndex + 1];
          if (encodedPath.startsWith('-')) {
            // Decode the path and sanitize to prevent path traversal attacks
            const decodedPath = '/' + encodedPath.slice(1).replace(/-/g, '/');
            const normalizedPath = normalize(decodedPath);

            // Validate: must be absolute and not contain traversal after normalization
            if (isAbsolute(normalizedPath) && !normalizedPath.includes('..')) {
              projectPath = normalizedPath;
            }
          }
        }
      }
    } catch {
      continue;
    }
  }

  if (!sessionId) return null;

  return {
    sessionId,
    projectPath,
    cwd: cwd || projectPath,
    startedAt,
  };
}
