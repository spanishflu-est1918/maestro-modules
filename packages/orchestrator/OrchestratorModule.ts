/**
 * Orchestrator Module
 *
 * Automates project startup workflows with:
 * - Launch button in SpaceCard tab row (WorkflowLaunchButton)
 * - Workflow configuration drawer
 * - Commands for starting projects
 */

import { MaestroModule } from '@/lib/maestro-sdk';
import { WorkflowLaunchButton } from './WorkflowLaunchButton';

export default class OrchestratorModule extends MaestroModule {
  onload() {
    // Register the workflow launch button as a space widget
    this.registerSpaceWidget({
      id: 'workflow-launch',
      component: WorkflowLaunchButton,
      section: 'tabs', // Render in the tabs row
      order: 0, // Before tabs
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

    console.debug('[OrchestratorModule] Loaded');
  }

  onunload() {
    console.debug('[OrchestratorModule] Unloaded');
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

