/**
 * Orchestrator Module
 * 
 * Automates project startup workflows with:
 * - Play button widget in SpaceCard footer
 * - Workflow configuration drawer
 * - Commands for starting projects
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { OrchestratorWidget } from './OrchestratorWidget';

export default class OrchestratorModule extends MaestroModule {
  async onload() {
    // Register the space widget (play button in SpaceCard footer)
    this.registerSpaceWidget({
      id: 'orchestrator-widget',
      component: OrchestratorWidget,
      section: 'footer',
      order: 0,
    });

    // Register start project command
    this.addCommand({
      id: 'start-project',
      name: 'Start Project',
      shortcut: 'Cmd+Shift+R', // R for Run
      callback: () => this.startActiveSpaceWorkflow(),
    });

    // Register configure workflow command
    this.addCommand({
      id: 'configure-workflow',
      name: 'Configure Workflow',
      callback: () => this.openWorkflowConfig(),
    });

    console.log('[OrchestratorModule] Loaded');
  }

  onunload() {
    console.log('[OrchestratorModule] Unloaded');
  }

  private startActiveSpaceWorkflow() {
    const { activeSpace } = this.app.workspace;
    if (!activeSpace) return;
    
    // Dispatch event to trigger workflow start
    // The widget will pick this up
    window.dispatchEvent(new CustomEvent('orchestrator:start', {
      detail: { spaceId: activeSpace.id }
    }));
  }

  private openWorkflowConfig() {
    const { activeSpace } = this.app.workspace;
    if (!activeSpace) return;
    
    // Dispatch event to open config drawer
    window.dispatchEvent(new CustomEvent('orchestrator:configure', {
      detail: { spaceId: activeSpace.id }
    }));
  }
}

