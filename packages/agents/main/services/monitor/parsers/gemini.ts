// Agent Monitor - Gemini CLI Session Extractor
// Extracts session metadata from Gemini CLI checkpoint JSON files

// ============================================
// SESSION EXTRACTION
// ============================================

export interface GeminiSessionMeta {
  sessionId: string;
  cwd: string;
}

interface GeminiCheckpoint {
  sessionId?: string;
  id?: string;
  cwd?: string;
  workingDirectory?: string;
}

export function extractGeminiSessionMeta(content: string): GeminiSessionMeta | null {
  try {
    const checkpoint = JSON.parse(content) as GeminiCheckpoint;
    const sessionId = checkpoint.sessionId || checkpoint.id;
    const cwd = checkpoint.cwd || checkpoint.workingDirectory;

    if (sessionId) {
      return {
        sessionId,
        cwd: cwd || '',
      };
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}
