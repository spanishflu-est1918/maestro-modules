/**
 * Terminal Module Service Types
 *
 * Types for services registered by the terminal module.
 * These are used by other modules that need to interact with terminal services.
 */

/**
 * Terminal bridge service interface - for writing/resizing PTY sessions
 */
export interface TerminalBridgeService {
  write: (id: string, data: string, seq?: number) => void;
  resize: (id: string, cols: number, rows: number) => void;
}

/**
 * Terminal frame - data sent from server to client
 */
export interface TerminalFrame {
  id: string;
  seq: number;
  ts: number;
  data: string;
}

/**
 * PTY spawn options
 */
export interface PtySpawnOptions {
  cols?: number;
  rows?: number;
  cwd?: string;
  env?: Record<string, string>;
  virtualId?: string;
}

/**
 * PTY instance interface
 */
export interface PtyInstance {
  reconnected?: boolean;
  onData(handler: (data: string) => void): void;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  onExit(handler: (exitCode: { exitCode: number }) => void): void;
  kill?(): void;
}
