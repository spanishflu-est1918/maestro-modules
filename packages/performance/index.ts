/**
 * Performance Module
 *
 * Real-time performance monitoring for system metrics in status bar.
 * Per-space metrics are displayed inline in SpaceCard footer.
 */

export { default } from './PerformanceModule';
export { PerformanceStatusBarItem } from './components/PerformanceStatusBarItem';

// Re-export store utilities for use elsewhere
export {
  performanceStore,
  performanceActions,
  usePerformanceStore,
  formatMemory,
  formatCpu,
  getTabMetrics,
  getSpaceMetrics,
} from '@/stores/performance.store';
