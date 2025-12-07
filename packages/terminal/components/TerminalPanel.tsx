import React, { useState } from 'react';
import { Palette, Copy, Download } from 'lucide-react';
import { XTermWrapper } from './XTermWrapper';
import type { TerminalTheme } from './XTermWrapper';
import type { TerminalState } from './terminal.utils';

interface TerminalPanelProps {
  segmentId: string;
  initialState?: TerminalState;
  /** Initial working directory */
  cwd?: string;
  /** Initial command to run after shell spawns */
  initialCommand?: string;
  onStateChange?: (state: TerminalState) => void;
}

const THEMES: { value: TerminalTheme; label: string }[] = [
  { value: 'termius-dark', label: 'Termius' },
  { value: 'dracula', label: 'Dracula' },
  { value: 'nord', label: 'Nord' },
];

export function TerminalPanel({
  segmentId,
  initialState,
  cwd,
  initialCommand,
  onStateChange,
}: TerminalPanelProps) {
  const [theme, setTheme] = useState<TerminalTheme>(initialState?.theme || 'termius-dark');
  const [showControls, setShowControls] = useState(false);

  return (
    <div
      className="terminal-panel relative flex flex-col h-full w-full overflow-hidden"
      onMouseEnter={() => setShowControls(true)}
      onMouseLeave={() => setShowControls(false)}
    >
      {/* Floating controls - top right */}
      <div
        className="absolute top-2 right-2 z-10 flex items-center gap-1 px-1.5 py-1 rounded-md transition-all duration-200"
        style={{
          background: 'rgba(30, 30, 30, 0.9)',
          backdropFilter: 'blur(8px)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          opacity: showControls ? 1 : 0,
          transform: showControls ? 'translateY(0)' : 'translateY(-4px)',
          pointerEvents: showControls ? 'auto' : 'none',
        }}
      >
        {/* Theme selector */}
        <div className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-white/10 transition-colors">
          <Palette className="w-3 h-3 text-muted-foreground" />
          <select
            value={theme}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
              setTheme(e.target.value as TerminalTheme)
            }
            className="text-xs bg-transparent border-none focus:outline-none cursor-pointer text-muted-foreground hover:text-foreground"
          >
            {THEMES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="w-px h-4 bg-white/10" />

        {/* Copy */}
        <button
          className="p-1.5 rounded hover:bg-white/10 transition-colors text-muted-foreground hover:text-foreground"
          title="Copy output"
        >
          <Copy className="w-3 h-3" />
        </button>

        {/* Download */}
        <button
          className="p-1.5 rounded hover:bg-white/10 transition-colors text-muted-foreground hover:text-foreground"
          title="Download log"
        >
          <Download className="w-3 h-3" />
        </button>
      </div>

      {/* Terminal content */}
      <div className="flex-1 overflow-hidden">
        <XTermWrapper
          segmentId={segmentId}
          theme={theme}
          cwd={cwd || initialState?.cwd}
          initialCommand={initialCommand || initialState?.initialCommand}
          initialState={initialState}
          onStateChange={onStateChange}
        />
      </div>
    </div>
  );
}
