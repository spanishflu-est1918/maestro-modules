/**
 * Terminal Buffer Service
 *
 * Maintains a rolling buffer of terminal output per agent session.
 * Used by the status summarizer to generate LLM-powered summaries.
 */

import stripAnsi from 'strip-ansi';

const MAX_BUFFER_SIZE = 4096; // 4KB per session
const ACTIVITY_DEBOUNCE_MS = 5000; // Wait 5s after activity before summarizing

interface SessionBuffer {
  content: string;
  lastActivityAt: number;
  pendingSummaryTimeout?: NodeJS.Timeout;
}

type SummaryCallback = (sessionId: string, buffer: string) => void;

class TerminalBufferService {
  private buffers = new Map<string, SessionBuffer>();
  private onSummaryNeeded: SummaryCallback | null = null;

  /**
   * Register callback for when a session needs summarization
   */
  setSummaryCallback(callback: SummaryCallback): void {
    this.onSummaryNeeded = callback;
  }

  /**
   * Append terminal data to a session's buffer
   */
  append(sessionId: string, data: string): void {
    const cleanData = stripAnsi(data);

    let buffer = this.buffers.get(sessionId);
    if (!buffer) {
      buffer = { content: '', lastActivityAt: Date.now() };
      this.buffers.set(sessionId, buffer);
    }

    // Append and trim to max size (keeping most recent)
    buffer.content += cleanData;
    if (buffer.content.length > MAX_BUFFER_SIZE) {
      buffer.content = buffer.content.slice(-MAX_BUFFER_SIZE);
    }

    buffer.lastActivityAt = Date.now();

    // Debounce summary trigger
    if (buffer.pendingSummaryTimeout) {
      clearTimeout(buffer.pendingSummaryTimeout);
    }

    buffer.pendingSummaryTimeout = setTimeout(() => {
      this.triggerSummary(sessionId);
    }, ACTIVITY_DEBOUNCE_MS);
  }

  /**
   * Get the current buffer content for a session
   */
  getBuffer(sessionId: string): string {
    return this.buffers.get(sessionId)?.content ?? '';
  }

  /**
   * Clear a session's buffer (call on session end)
   */
  clear(sessionId: string): void {
    const buffer = this.buffers.get(sessionId);
    if (buffer?.pendingSummaryTimeout) {
      clearTimeout(buffer.pendingSummaryTimeout);
    }
    this.buffers.delete(sessionId);
  }

  /**
   * Get time since last activity
   */
  getIdleTime(sessionId: string): number {
    const buffer = this.buffers.get(sessionId);
    if (!buffer) return Infinity;
    return Date.now() - buffer.lastActivityAt;
  }

  private triggerSummary(sessionId: string): void {
    const buffer = this.buffers.get(sessionId);
    if (!buffer || !this.onSummaryNeeded) return;

    // Only summarize if we have meaningful content
    if (buffer.content.trim().length > 50) {
      this.onSummaryNeeded(sessionId, buffer.content);
    }
  }
}

export const terminalBuffer = new TerminalBufferService();
