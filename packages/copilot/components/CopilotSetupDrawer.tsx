/**
 * Copilot Setup Drawer
 *
 * First-time configuration for choosing provider:
 * - Claude Code (requires `claude login`)
 * - OpenRouter (requires API key)
 *
 * Uses FamilyDrawer for smooth, app-like drawer experience.
 */

import { useState } from 'react';
import {
  FamilyDrawerRoot,
  FamilyDrawerPortal,
  FamilyDrawerOverlay,
  FamilyDrawerContent,
  FamilyDrawerAnimatedWrapper,
  FamilyDrawerAnimatedContent,
  FamilyDrawerHeader,
  FamilyDrawerButton,
  FamilyDrawerClose,
  useFamilyDrawer,
} from '@/components/ui/family-drawer';
import { copilotActions } from '../lib/copilot.store';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Sparkles, Key, Terminal, ExternalLink, Check, ArrowLeft } from 'lucide-react';

interface CopilotSetupDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete: () => void;
}

export function CopilotSetupDrawer({ open, onOpenChange, onComplete }: CopilotSetupDrawerProps) {
  return (
    <FamilyDrawerRoot 
      open={open} 
      onOpenChange={onOpenChange}
      defaultView="choose"
    >
      <FamilyDrawerPortal>
        <FamilyDrawerOverlay />
        <FamilyDrawerContent>
          <FamilyDrawerAnimatedWrapper>
            <FamilyDrawerAnimatedContent>
              <SetupViews onComplete={onComplete} />
            </FamilyDrawerAnimatedContent>
          </FamilyDrawerAnimatedWrapper>
        </FamilyDrawerContent>
      </FamilyDrawerPortal>
    </FamilyDrawerRoot>
  );
}

function SetupViews({ onComplete }: { onComplete: () => void }) {
  const { view, setView } = useFamilyDrawer();

  if (view === 'openrouter') {
    return <OpenRouterView onComplete={onComplete} onBack={() => setView('choose')} />;
  }

  return <ChooseProviderView onComplete={onComplete} onSelectOpenRouter={() => setView('openrouter')} />;
}

function ChooseProviderView({ 
  onComplete, 
  onSelectOpenRouter 
}: { 
  onComplete: () => void;
  onSelectOpenRouter: () => void;
}) {
  const handleSelectClaudeCode = () => {
    copilotActions.completeSetup('claude-code');
    onComplete();
  };

  return (
    <div className="space-y-4">
      <FamilyDrawerHeader
        icon={
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center mx-auto">
            <Sparkles className="w-7 h-7 text-primary" />
          </div>
        }
        title="Welcome to Copilot"
        description="Choose how you want to connect to AI"
      />

      <div className="space-y-3 mt-6">
        <FamilyDrawerButton onClick={handleSelectClaudeCode}>
          <div className="w-10 h-10 rounded-xl bg-orange-500/20 flex items-center justify-center shrink-0">
            <Terminal className="w-5 h-5 text-orange-400" />
          </div>
          <div className="flex-1 text-left">
            <div className="font-semibold">Claude Code</div>
            <div className="text-xs text-muted-foreground">Use Claude Pro/Max subscription</div>
          </div>
        </FamilyDrawerButton>

        <FamilyDrawerButton onClick={onSelectOpenRouter}>
          <div className="w-10 h-10 rounded-xl bg-violet-500/20 flex items-center justify-center shrink-0">
            <Key className="w-5 h-5 text-violet-400" />
          </div>
          <div className="flex-1 text-left">
            <div className="font-semibold">OpenRouter</div>
            <div className="text-xs text-muted-foreground">Bring your own API key</div>
          </div>
        </FamilyDrawerButton>
      </div>

      <FamilyDrawerClose />
    </div>
  );
}

function OpenRouterView({ 
  onComplete, 
  onBack 
}: { 
  onComplete: () => void;
  onBack: () => void;
}) {
  const [apiKey, setApiKey] = useState('');

  const handleSave = () => {
    if (!apiKey.trim()) return;
    copilotActions.completeSetup('openrouter', { openRouterKey: apiKey });
    onComplete();
  };

  return (
    <div className="space-y-4">
      <button
        onClick={onBack}
        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </button>

      <FamilyDrawerHeader
        icon={
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500/20 to-purple-500/10 flex items-center justify-center mx-auto">
            <Key className="w-7 h-7 text-violet-400" />
          </div>
        }
        title="OpenRouter API Key"
        description="Your key is stored locally, never shared"
      />

      <div className="space-y-3">
        <Input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="sk-or-v1-..."
          className="font-mono text-sm bg-muted/50 h-12"
        />

        <a
          href="https://openrouter.ai/keys"
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-1 text-xs text-primary hover:underline"
        >
          Get an API key <ExternalLink className="w-3 h-3" />
        </a>

        <Button
          onClick={handleSave}
          disabled={!apiKey.trim()}
          className="w-full h-12 text-base rounded-full"
        >
          <Check className="w-4 h-4 mr-2" />
          Continue
        </Button>
      </div>

      <FamilyDrawerClose />
    </div>
  );
}
