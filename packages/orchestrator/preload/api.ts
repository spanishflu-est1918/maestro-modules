/**
 * Orchestrator Module - Preload API
 */

import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
interface OrchestratorOpenTabOptions {
  spaceId: string;
  command: string;
  cwd?: string;
  name?: string;
}

interface OrchestratorCreateTabEvent {
  spaceId: string;
  segmentId: string;
  command: string;
  cwd?: string;
  name?: string;
}

const CHANNELS = {
  CHECK_DOCKER_DAEMON: 'orchestrator:check-docker-daemon',
  WAIT_FOR_DOCKER_DAEMON: 'orchestrator:wait-for-docker-daemon',
  DOCKER_START: 'orchestrator:docker-start',
  DOCKER_STOP: 'orchestrator:docker-stop',
  DOCKER_RUN: 'orchestrator:docker-run',
  CHECK_DOCKER_CONTAINER_STATUS: 'orchestrator:check-docker-container-status',
  LIST_DOCKER_CONTAINERS: 'orchestrator:list-docker-containers',
  LIST_DOCKER_IMAGES: 'orchestrator:list-docker-images',
  OPEN_APP: 'orchestrator:open-app',
  EXPAND_PATH: 'orchestrator:expand-path',
  OPEN_TAB: 'orchestrator:open-terminal',
  CREATE_TAB: 'orchestrator:create-terminal',
};

export function expose(): void {
  contextBridge.exposeInMainWorld('maestro', {
    orchestrator: {
      checkDockerDaemon: (): Promise<boolean> =>
        ipcRenderer.invoke(CHANNELS.CHECK_DOCKER_DAEMON) as Promise<boolean>,

      waitForDockerDaemon: (timeoutMs: number): Promise<boolean> =>
        ipcRenderer.invoke(CHANNELS.WAIT_FOR_DOCKER_DAEMON, timeoutMs) as Promise<boolean>,

      dockerStart: (containerName: string): Promise<{ success: boolean; error?: string }> =>
        ipcRenderer.invoke(CHANNELS.DOCKER_START, containerName) as Promise<{ success: boolean; error?: string }>,

      dockerStop: (containerName: string): Promise<{ success: boolean; error?: string }> =>
        ipcRenderer.invoke(CHANNELS.DOCKER_STOP, containerName) as Promise<{ success: boolean; error?: string }>,

      checkDockerContainerStatus: (containerName: string): Promise<string> =>
        ipcRenderer.invoke(CHANNELS.CHECK_DOCKER_CONTAINER_STATUS, containerName) as Promise<string>,

      dockerRun: (containerName: string, options: {
        image: string;
        ports?: string[];
        env?: string[];
        volumes?: string[];
        remove?: boolean;
      }): Promise<{ success: boolean; error?: string }> =>
        ipcRenderer.invoke(CHANNELS.DOCKER_RUN, containerName, options) as Promise<{ success: boolean; error?: string }>,

      openApp: (appName: string): Promise<{ success: boolean; error?: string }> =>
        ipcRenderer.invoke(CHANNELS.OPEN_APP, appName) as Promise<{ success: boolean; error?: string }>,

      listDockerContainers: (): Promise<string[]> =>
        ipcRenderer.invoke(CHANNELS.LIST_DOCKER_CONTAINERS) as Promise<string[]>,

      listDockerImages: (): Promise<string[]> =>
        ipcRenderer.invoke(CHANNELS.LIST_DOCKER_IMAGES) as Promise<string[]>,

      expandPath: (path: string): Promise<string> =>
        ipcRenderer.invoke(CHANNELS.EXPAND_PATH, path) as Promise<string>,

      openTerminal: (options: OrchestratorOpenTabOptions): Promise<string> =>
        ipcRenderer.invoke(CHANNELS.OPEN_TAB, options) as Promise<string>,

      onCreateTerminal: (callback: (data: OrchestratorCreateTabEvent) => void) => {
        const handler = (_event: IpcRendererEvent, data: OrchestratorCreateTabEvent) => callback(data);
        ipcRenderer.on(CHANNELS.CREATE_TAB, handler);
        return () => ipcRenderer.removeListener(CHANNELS.CREATE_TAB, handler);
      },
    },
  });
}
