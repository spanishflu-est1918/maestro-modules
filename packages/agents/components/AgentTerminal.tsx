// AgentTerminal - Connects to an existing PTY session (for mobile-launched agents)
// Unlike XTermWrapper which spawns a new shell, this connects to an existing session

import { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { WebglAddon } from '@xterm/addon-webgl';
import { termiusDark } from '@/components/Terminal/themes';
import '@xterm/xterm/css/xterm.css';

interface AgentTerminalProps {
  sessionId: string;
  className?: string;
}

export function AgentTerminal({ sessionId, className = '' }: AgentTerminalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const hasConnectedRef = useRef(false);
  const [, setIsConnected] = useState(false);

  useEffect(() => {
    if (!containerRef.current || terminalRef.current) return;

    // Reset connection state for new session
    hasConnectedRef.current = false;

    // Create terminal instance
    const terminal = new Terminal({
      theme: termiusDark,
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

    terminal.loadAddon(fitAddon);
    terminal.loadAddon(webLinksAddon);

    // Try WebGL
    try {
      const webglAddon = new WebglAddon();
      terminal.loadAddon(webglAddon);
    } catch (e) {
      console.warn('WebGL addon failed to load', e);
    }

    terminal.open(containerRef.current);
    
    terminalRef.current = terminal;
    fitAddonRef.current = fitAddon;

    // Fit after a short delay to ensure container has dimensions
    const fitTimeout = setTimeout(() => {
      if (containerRef.current && containerRef.current.offsetWidth > 0) {
        try {
          fitAddon.fit();
        } catch (e) {
          console.warn('Initial fit failed:', e);
        }
      }
    }, 50);

    // Connect to existing PTY session via IPC
    const cleanupData = window.agent.onPtyData((data: { sessionId: string; data: string }) => {
      if (data.sessionId === sessionId) {
        terminal.write(data.data);
        if (!hasConnectedRef.current) {
          hasConnectedRef.current = true;
          setIsConnected(true);
        }
      }
    });

    // Handle terminal input - send to PTY via IPC
    terminal.onData((data) => {
      void window.agent.ptyWrite(sessionId, data);
    });

    // Handle resize
    terminal.onResize((e) => {
      void window.agent.ptyResize(sessionId, e.cols, e.rows);
    });

    // Initial resize notification
    void window.agent.ptyResize(sessionId, terminal.cols, terminal.rows);

    // Handle window resize
    const handleResize = () => {
      if (containerRef.current && containerRef.current.offsetWidth > 0) {
        try {
          fitAddon.fit();
        } catch (e) {
          console.warn('Resize fit failed:', e);
        }
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      clearTimeout(fitTimeout);
      cleanupData();
      window.removeEventListener('resize', handleResize);
      terminal.dispose();
      terminalRef.current = null;
      fitAddonRef.current = null;
    };
  }, [sessionId]);

  return (
    <div
      ref={containerRef}
      className={`h-full w-full ${className}`}
      style={{ background: '#0f0f0f' }}
    />
  );
}

