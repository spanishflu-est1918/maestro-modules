/**
 * Browser Module
 *
 * v2: Uses MaestroModule class (see BrowserModule.ts)
 * This file just exports components for direct imports.
 */

// v2 module class (main entry point)
export { default as BrowserModule } from './BrowserModule';

// Components (for direct imports if needed)
export { BrowserTab } from './BrowserTab';
export { manifest } from './manifest';
export * from './types';

