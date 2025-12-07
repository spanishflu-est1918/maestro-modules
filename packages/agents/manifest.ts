import type { ModuleInfo } from '@/lib/module-registry';

const manifest: ModuleInfo = {
  id: 'agents',
  name: 'Agents',
  description: 'AI agent integration for Claude Code, Codex CLI, and Gemini CLI',
  icon: 'Bot',
  category: 'ai',
  canDisable: true,
};

export default manifest;
