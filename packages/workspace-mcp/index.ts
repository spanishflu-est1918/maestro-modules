/**
 * Workspace MCP Module
 *
 * Exposes core workspace actions as MCP tools for AI assistants.
 */

import WorkspaceMcpModule from './WorkspaceMcpModule';
import type { ModuleManifestV2 } from '@/lib/maestro-sdk/types';

export const manifest: ModuleManifestV2 = {
  id: 'workspace-mcp',
  name: 'Workspace MCP',
  version: '1.0.0',
  description: 'Exposes workspace actions as MCP tools for AI assistants',
  author: 'Maestro',
};

export { WorkspaceMcpModule };
export default WorkspaceMcpModule;
