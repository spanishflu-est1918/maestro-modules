/**
 * Orchestrator Module Window API Types
 *
 * Types for window.maestro.orchestrator API.
 * The orchestrator module provides workflow automation including
 * opening terminals as part of workflows.
 */

export interface OrchestratorOpenTabOptions {
  spaceId: string;
  command: string;
  cwd?: string;
  name?: string;
}

export interface OrchestratorCreateTabEvent {
  spaceId: string;
  segmentId: string;
  command: string;
  cwd?: string;
  name?: string;
}

export interface OrchestratorAPI {
  checkDockerDaemon: () => Promise<boolean>;
  waitForDockerDaemon: (timeoutMs: number) => Promise<boolean>;
  dockerStart: (containerName: string) => Promise<{ success: boolean; error?: string }>;
  dockerStop: (containerName: string) => Promise<{ success: boolean; error?: string }>;
  dockerRun: (
    containerName: string,
    options: {
      image: string;
      ports?: string[];
      env?: string[];
      volumes?: string[];
      remove?: boolean;
    }
  ) => Promise<{ success: boolean; error?: string }>;
  checkDockerContainerStatus: (containerName: string) => Promise<string>;
  openApp: (appName: string) => Promise<{ success: boolean; error?: string }>;
  expandPath: (path: string) => Promise<string>;
  openTab: (options: OrchestratorOpenTabOptions) => Promise<string>;
  onCreateTab: (callback: (data: OrchestratorCreateTabEvent) => void) => () => void;
}

declare global {
  interface MaestroAPI {
    orchestrator: OrchestratorAPI;
  }

  interface Window {
    maestro: MaestroAPI;
  }
}

export {};
