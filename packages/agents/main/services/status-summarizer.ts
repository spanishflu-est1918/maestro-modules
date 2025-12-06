/**
 * Status Summarizer Service
 *
 * Uses free OpenRouter models to generate human-readable summaries
 * of what an agent is currently doing based on terminal output.
 *
 * Features:
 * - Cycles through free models on failure
 * - Debounced to avoid excessive API calls
 * - Returns structured status (active/waiting/error)
 */

import { generateText } from 'ai';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import { getOpenRouterKey } from '@/services/secure-store';

// Free models on OpenRouter (as of Dec 2024)
// Ordered by preference: speed, reliability, quality
const FREE_MODELS = [
  'nvidia/nemotron-nano-9b-v2:free',
  'amazon/nova-2-lite:free',
  'allenai/olmo-3-32b-think:free',
  'arcee-ai/trinity-mini:free',
  'openai/gpt-oss-120b:free',
  'kwaipilot/kat-coder-pro-v1:free',
  'meituan/longcat-flash-chat:free',
  'alibaba/tongyi-deepresearch-30b-a3b:free',
  'nvidia/nemotron-nano-12b-2-vl:free',
  'tngtech/r1t-chimera:free',
];

let currentModelIndex = 0;

export interface StatusSummary {
  summary: string; // "Running pytest after fixing auth"
  status: 'active' | 'waiting' | 'idle' | 'error';
  model?: string; // Which model generated this
}

const SYSTEM_PROMPT = `You analyze terminal output from AI coding assistants (Claude, Codex, Gemini, Cursor).

Your task: Describe what the agent is currently doing in ONE short phrase (max 8 words).

Rules:
- Be specific: "Running pytest" not "executing command"
- Use present tense: "Editing auth.ts" not "Edited"
- If agent is waiting for input, say "Waiting for user input"
- If you see an error, say "Error: [brief description]"
- Focus on the MOST RECENT activity

Examples:
- "Reading src/components/Button.tsx"
- "Running npm install"
- "Editing database migration"
- "Searching for API endpoints"
- "Waiting for user input"
- "Error: build failed"

Reply with ONLY the short phrase, nothing else.`;

/**
 * Generate a status summary from terminal output
 */
export async function summarizeAgentStatus(
  terminalOutput: string
): Promise<StatusSummary> {
  const apiKey = await getOpenRouterKey();

  if (!apiKey) {
    return inferStatusWithoutLLM(terminalOutput);
  }

  const openrouter = createOpenRouter({ apiKey });

  // Take last ~3000 chars for context
  const recentOutput = terminalOutput.slice(-3000);

  // Try each model until one succeeds
  for (let attempts = 0; attempts < FREE_MODELS.length; attempts++) {
    const model = FREE_MODELS[currentModelIndex];

    try {
      const result = await generateText({
        model: openrouter.chat(model),
        system: SYSTEM_PROMPT,
        prompt: recentOutput,
      });

      const summary = result.text.trim();
      const status = inferStatus(summary, recentOutput);

      return {
        summary,
        status,
        model,
      };
    } catch (err) {
      console.debug(
        `[StatusSummarizer] Model ${model} failed:`,
        err instanceof Error ? err.message : err
      );
      // Rotate to next model
      currentModelIndex = (currentModelIndex + 1) % FREE_MODELS.length;
    }
  }

  // All models failed, use heuristic fallback
  return inferStatusWithoutLLM(terminalOutput);
}

/**
 * Infer status from LLM summary
 */
function inferStatus(
  summary: string,
  _output: string
): StatusSummary['status'] {
  const lower = summary.toLowerCase();

  if (lower.includes('waiting') || lower.includes('input')) {
    return 'waiting';
  }

  if (lower.includes('error') || lower.includes('failed')) {
    return 'error';
  }

  if (
    lower.includes('idle') ||
    lower.includes('done') ||
    lower.includes('completed')
  ) {
    return 'idle';
  }

  return 'active';
}

/**
 * Fallback: Infer status without LLM
 */
function inferStatusWithoutLLM(terminalOutput: string): StatusSummary {
  const lower = terminalOutput.toLowerCase();
  const recent = lower.slice(-500);

  // Check for waiting patterns
  if (
    recent.includes('?') ||
    recent.includes('y/n') ||
    recent.includes('[y]') ||
    recent.includes('continue?') ||
    recent.includes('confirm')
  ) {
    return { summary: 'Waiting for input', status: 'waiting' };
  }

  // Check for errors
  if (recent.includes('error:') || recent.includes('failed')) {
    return { summary: 'Error occurred', status: 'error' };
  }

  // Check for common activities
  if (recent.includes('reading') || recent.includes('read file')) {
    return { summary: 'Reading files', status: 'active' };
  }

  if (recent.includes('writing') || recent.includes('edit')) {
    return { summary: 'Editing files', status: 'active' };
  }

  if (recent.includes('running') || recent.includes('$ ')) {
    return { summary: 'Running command', status: 'active' };
  }

  if (recent.includes('searching') || recent.includes('grep')) {
    return { summary: 'Searching codebase', status: 'active' };
  }

  return { summary: 'Working...', status: 'active' };
}

/**
 * Request a summary on demand (for UI refresh)
 */
export async function requestSummary(
  sessionId: string,
  getBuffer: (id: string) => string
): Promise<StatusSummary> {
  const buffer = getBuffer(sessionId);

  if (!buffer || buffer.trim().length < 50) {
    return { summary: 'Starting...', status: 'active' };
  }

  return summarizeAgentStatus(buffer);
}
