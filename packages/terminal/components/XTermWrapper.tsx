import { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { SearchAddon } from '@xterm/addon-search';
import { WebglAddon } from '@xterm/addon-webgl';
import '@xterm/xterm/css/xterm.css';

import { termiusDark, dracula, nord } from './themes';
import type { TerminalState } from './terminal.utils';
import { saveTerminalState } from './terminal.utils';

export type TerminalTheme = 'termius-dark' | 'dracula' | 'nord';

interface XTermWrapperProps {
  segmentId: string;
  initialState?: TerminalState;
  theme?: TerminalTheme;
  /** Initial working directory */
  cwd?: string;
  /** Initial command to run after shell spawns */
  initialCommand?: string;
  onData?: (data: string) => void;
  onStateChange?: (state: TerminalState) => void;
  className?: string;
}

const THEMES = {
  'termius-dark': termiusDark,
  dracula: dracula,
  nord: nord,
};

export function XTermWrapper({
  segmentId,
  theme = 'termius-dark',
  cwd,
  initialCommand,
  onData,
  onStateChange,
  className = '',
}: XTermWrapperProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const isInitializedRef = useRef(false);

  // Initialize terminal - Activity component keeps this alive, so it only runs once!
  useEffect(() => {
    if (!containerRef.current || isInitializedRef.current) return;

    // Create terminal instance
    const terminal = new Terminal({
      theme: THEMES[theme],
      fontFamily: '"JetBrains Mono Variable", "JetBrains Mono", monospace',
      fontSize: 14,
      lineHeight: 1.2,
      cursorBlink: true,
      cursorStyle: 'block',
      allowTransparency: true,
      scrollback: 10000,
      convertEol: true,
    });

    // Create addons
    const fitAddon = new FitAddon();
    const webLinksAddon = new WebLinksAddon();
    const searchAddon = new SearchAddon();

    // Load addons
    terminal.loadAddon(fitAddon);
    terminal.loadAddon(webLinksAddon);
    terminal.loadAddon(searchAddon);

    // Load WebGL addon (with fallback to canvas renderer)
    try {
      const webglAddon = new WebglAddon();
      terminal.loadAddon(webglAddon);
    } catch (e) {
      console.warn('WebGL addon failed to load, falling back to canvas renderer', e);
    }

    // Open terminal in container
    terminal.open(containerRef.current);
    fitAddon.fit();

    // Spawn shell using window.pty API
    // Prioritize the user's configured shell from the environment
    const userShell = window.pty.defaultShell;

    const shell = userShell || (navigator.platform.toLowerCase().includes('win')
      ? 'powershell.exe'
      : navigator.platform.toLowerCase().includes('mac')
        ? '/bin/zsh'
        : '/bin/bash');

    // Wrap async spawn in IIFE since useEffect callback cannot be async
    void (async () => {
      try {
        const pty = await window.pty.spawn(shell, [], {
          cols: terminal.cols,
          rows: terminal.rows,
          cwd: cwd || undefined,
          virtualId: segmentId,
        });

        // Check if this is a reconnection to an existing PTY session
        const isReconnect = (pty as { reconnected?: boolean }).reconnected === true;
        if (isReconnect) {
          // eslint-disable-next-line no-console
          console.debug(`[Terminal] Reconnected to existing PTY session: ${segmentId}`);
        }

        // Transport data from PTY to terminal
        pty.onData((data: string) => {
          terminal.write(data);
        });

        // Handle terminal input - send to PTY
        terminal.onData((data) => {
          pty.write(data);
          if (onData) {
            onData(data);
          }
        });

        // Handle terminal resize - sync with PTY
        terminal.onResize((e) => {
          pty.resize(e.cols, e.rows);
        });

        // Handle PTY exit
        pty.onExit(({ exitCode }: { exitCode: number }) => {
          terminal.write(`\n\nProcess exited with code: ${exitCode}\n`);
        });

        // Store PTY reference
        (terminal as unknown as { _pty: typeof pty })._pty = pty;

        // Send initial command only for NEW terminal sessions, not reconnects
        if (initialCommand && !isReconnect) {
          setTimeout(() => {
            pty.write(initialCommand + '\n');
          }, 300);
        }
      } catch (err) {
        console.error('Failed to spawn shell:', err);
        terminal.writeln('\x1b[1;31mFailed to spawn shell\x1b[0m');
      }
    })();

    // Store refs
    terminalRef.current = terminal;
    fitAddonRef.current = fitAddon;
    isInitializedRef.current = true;

    // Auto-save state periodically
    const saveInterval = setInterval(() => {
      if (onStateChange && terminalRef.current) {
        const state = saveTerminalState(terminalRef.current, theme);
        onStateChange(state);
      }
    }, 5000); // Save every 5 seconds

    // Handle container resize - fit terminal to container
    const resizeObserver = new ResizeObserver(() => {
      if (fitAddonRef.current) {
        try {
          fitAddonRef.current.fit();
        } catch (e) {
          // Ignore fit errors during rapid resizing
        }
      }
    });

    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    // Cleanup - runs when Activity hides this component
    return () => {
      // Save state one final time
      if (onStateChange && terminalRef.current) {
        const state = saveTerminalState(terminalRef.current, theme);
        onStateChange(state);
      }

      clearInterval(saveInterval);
      resizeObserver.disconnect();

      // DON'T reset isInitializedRef or dispose terminal/PTY!
      // Activity will re-run this effect when tab becomes visible again,
      // but we want to skip re-initialization since everything is still alive
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segmentId]); // Only re-run if segmentId changes

  // Update theme when it changes
  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.options.theme = THEMES[theme];
    }
  }, [theme]);

  // Public API for parent components (not used, terminal already has these methods)

  // Get background color from current theme for seamless fill
  const bgColor = THEMES[theme]?.background || '#0d1117';

  return (
    <div
      ref={containerRef}
      className={`terminal-container h-full w-full py-2 px-3 ${className}`}
      style={{ background: bgColor }}
    />
  );
}
