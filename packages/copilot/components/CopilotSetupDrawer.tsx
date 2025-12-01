/**
 * Copilot Setup Drawer
 *
 * First-time configuration for choosing provider:
 * - Claude Code (requires `claude login`)
 * - OpenRouter (requires API key)
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { copilotActions, type CopilotProvider } from '../lib/copilot.store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { 
  Sparkles, 
  Key, 
  Terminal, 
  ExternalLink, 
  ChevronRight,
  Check,
  ArrowLeft
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface CopilotSetupDrawerProps {
  onComplete: () => void;
}

type SetupStep = 'choose' | 'openrouter-key';

export function CopilotSetupDrawer({ onComplete }: CopilotSetupDrawerProps) {
  const [step, setStep] = useState<SetupStep>('choose');
  const [apiKey, setApiKey] = useState('');

  const handleSelectClaudeCode = () => {
    copilotActions.completeSetup('claude-code');
    onComplete();
  };

  const handleSelectOpenRouter = () => {
    setStep('openrouter-key');
  };

  const handleSaveOpenRouter = () => {
    if (!apiKey.trim()) return;
    copilotActions.completeSetup('openrouter', { openRouterKey: apiKey });
    onComplete();
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-6 text-center border-b border-border/30">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center mx-auto mb-4">
          <Sparkles className="w-7 h-7 text-primary" />
        </div>
        <h2 className="text-xl font-semibold">Welcome to Copilot</h2>
        <p className="text-sm text-muted-foreground mt-1">
          {step === 'choose' 
            ? 'Choose how you want to connect'
            : 'Enter your OpenRouter API key'}
        </p>
      </div>

      {/* Content */}
      <div className="flex-1 p-4 overflow-y-auto">
        <AnimatePresence mode="wait">
          {step === 'choose' ? (
            <motion.div
              key="choose"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="space-y-3"
            >
              {/* Claude Code Option */}
              <ProviderCard
                icon={<Terminal className="w-6 h-6" />}
                title="Claude Code"
                description="Use your Claude Pro/Max subscription"
                features={[
                  'No API key needed',
                  'Access to built-in tools',
                  'File editing & commands'
                ]}
                footer={
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <span>Requires</span>
                    <code className="px-1 py-0.5 bg-muted rounded text-[10px]">claude login</code>
                  </div>
                }
                onClick={handleSelectClaudeCode}
                gradient="from-orange-500/20 to-amber-500/10"
                iconColor="text-orange-400"
              />

              {/* OpenRouter Option */}
              <ProviderCard
                icon={<Key className="w-6 h-6" />}
                title="OpenRouter"
                description="Bring your own API key"
                features={[
                  'Pay-per-use pricing',
                  'Multiple model options',
                  'No subscription needed'
                ]}
                footer={
                  <a
                    href="https://openrouter.ai/keys"
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-xs text-primary hover:underline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Get an API key <ExternalLink className="w-3 h-3" />
                  </a>
                }
                onClick={handleSelectOpenRouter}
                gradient="from-violet-500/20 to-purple-500/10"
                iconColor="text-violet-400"
              />
            </motion.div>
          ) : (
            <motion.div
              key="openrouter"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-4"
            >
              <button
                onClick={() => setStep('choose')}
                className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>

              <div className="p-4 rounded-xl bg-gradient-to-br from-violet-500/10 to-purple-500/5 border border-violet-500/20">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-lg bg-violet-500/20 flex items-center justify-center">
                    <Key className="w-5 h-5 text-violet-400" />
                  </div>
                  <div>
                    <h3 className="font-medium">OpenRouter API Key</h3>
                    <p className="text-xs text-muted-foreground">Stored locally, never shared</p>
                  </div>
                </div>

                <Input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-or-v1-..."
                  className="font-mono text-sm bg-background/50"
                />

                <p className="text-xs text-muted-foreground mt-2">
                  Your key is stored securely in your browser's local storage.
                </p>
              </div>

              <Button
                onClick={handleSaveOpenRouter}
                disabled={!apiKey.trim()}
                className="w-full h-12 text-base"
              >
                <Check className="w-4 h-4 mr-2" />
                Continue with OpenRouter
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

interface ProviderCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  features: string[];
  footer: React.ReactNode;
  onClick: () => void;
  gradient: string;
  iconColor: string;
}

function ProviderCard({
  icon,
  title,
  description,
  features,
  footer,
  onClick,
  gradient,
  iconColor,
}: ProviderCardProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'w-full p-4 rounded-xl text-left transition-all',
        'bg-gradient-to-br border',
        gradient,
        'border-border/50 hover:border-border',
        'hover:scale-[1.02] active:scale-[0.98]',
        'group'
      )}
    >
      <div className="flex items-start gap-3">
        <div className={cn(
          'w-12 h-12 rounded-xl flex items-center justify-center shrink-0',
          'bg-background/50 backdrop-blur-sm',
          iconColor
        )}>
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-base">{title}</h3>
            <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all" />
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">{description}</p>
          
          <ul className="mt-3 space-y-1">
            {features.map((feature, i) => (
              <li key={i} className="flex items-center gap-2 text-xs text-muted-foreground">
                <Check className="w-3 h-3 text-green-500" />
                {feature}
              </li>
            ))}
          </ul>
          
          <div className="mt-3 pt-3 border-t border-border/30">
            {footer}
          </div>
        </div>
      </div>
    </button>
  );
}

