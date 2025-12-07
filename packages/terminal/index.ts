/**
 * Terminal Module
 *
 * v2: Uses MaestroModule class (see TerminalModule.ts)
 * This file just exports components for direct imports.
 */

// v2 module class (main entry point)
export { default as TerminalModule } from './TerminalModule';

// Components (for direct imports if needed)
export { TerminalTab } from './TerminalTab';
export { manifest } from './manifest';
export * from './types';

// Main process bridge (for cross-module use)
export { terminalBridge } from './main/bridge';

