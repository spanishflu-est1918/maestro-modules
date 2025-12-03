// Agent Monitor - Codex CLI Session Extractor
// Extracts session metadata from Codex CLI JSONL files

// ============================================
// SESSION EXTRACTION
// ============================================

export interface CodexSessionMetaExtracted {
  sessionId: string;
  cwd: string;
  startTime: string;
}

interface CodexLogEntry {
  type: string;
  sessionId: string;
  cwd: string;
  startTime: string;
}

export function extractCodexSessionMeta(firstLine: string): CodexSessionMetaExtracted | null {
  try {
    const parsed = JSON.parse(firstLine) as CodexLogEntry;
    if (parsed.type === 'session_meta') {
      return {
        sessionId: parsed.sessionId,
        cwd: parsed.cwd,
        startTime: parsed.startTime,
      };
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}
