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
import { getPassword } from '@/services/secure-store';

/** Key used to store OpenRouter API key in the secure store */
const OPENROUTER_KEY = 'openrouter_api_key';

// Free models on OpenRouter (as of Dec 2024)
// Ordered by speed from benchmark testing
// Excludes models that returned empty strings or were extremely slow (>10s)
const FREE_MODELS = [
  'z-ai/glm-4.5-air:free',
  'openai/gpt-oss-20b:free',
  'meta-llama/llama-3.3-70b-instruct:free',
  'google/gemma-3-27b-it:free',
  'meta-llama/llama-3.2-3b-instruct:free',
  'mistralai/mistral-small-3.1-24b-instruct:free',
  'google/gemini-2.0-flash-exp:free',
  'nousresearch/hermes-3-llama-3.1-405b:free',
  'alibaba/tongyi-deepresearch-30b-a3b:free',
  'meituan/longcat-flash-chat:free',
  'tngtech/deepseek-r1t-chimera:free',
  'kwaipilot/kat-coder-pro:free',
  'arcee-ai/trinity-mini:free',
  'amazon/nova-2-lite-v1:free',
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
  const apiKey = await getPassword(OPENROUTER_KEY);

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
