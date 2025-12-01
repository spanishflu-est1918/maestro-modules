/**
 * Copilot Module
 *
 * v2: Uses MaestroModule class (see CopilotModule.ts)
 * This file just exports components for direct imports.
 */

// v2 module class (main entry point)
export { default as CopilotModule } from './CopilotModule';

// Components (for direct imports if needed)
export { CopilotSidebar } from './components/CopilotSidebar';
export { CopilotChat } from './components/CopilotChat';
export { CopilotSettingsModal } from './components/CopilotSettingsModal';
export { CopilotSetupDrawer } from './components/CopilotSetupDrawer';
export { HistoryDrawer } from './components/HistoryDrawer';

// Store and actions
export { copilotStore, copilotActions, useCopilotStore } from './lib/copilot.store';
export type { CopilotProvider } from './lib/copilot.store';

// Hooks
export { useWorkspaceCopilot } from './hooks/use-workspace-copilot';


