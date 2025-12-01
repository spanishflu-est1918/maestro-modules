import { useState } from 'react';
import { useCopilotStore, copilotActions } from '../lib/copilot.store';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Settings2, Sparkles, Zap, Rocket, Terminal, Key, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CopilotSettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const CLAUDE_MODELS = [
  { id: 'sonnet' as const, name: 'Sonnet', description: 'Balanced', icon: Sparkles },
  { id: 'opus' as const, name: 'Opus', description: 'Most capable', icon: Rocket },
  { id: 'haiku' as const, name: 'Haiku', description: 'Fast', icon: Zap },
];

const OPENROUTER_MODELS = [
  { id: 'anthropic/claude-3.5-sonnet', name: 'Claude 3.5 Sonnet' },
  { id: 'anthropic/claude-3-opus', name: 'Claude 3 Opus' },
  { id: 'openai/gpt-4o', name: 'GPT-4o' },
  { id: 'openai/gpt-4-turbo', name: 'GPT-4 Turbo' },
  { id: 'google/gemini-pro-1.5', name: 'Gemini Pro 1.5' },
  { id: 'meta-llama/llama-3.1-405b-instruct', name: 'Llama 3.1 405B' },
];

export function CopilotSettingsModal({ open, onOpenChange }: CopilotSettingsModalProps) {
  const { provider, model, openRouterKey, openRouterModel } = useCopilotStore();
  
  const [selectedModel, setSelectedModel] = useState(model);
  const [selectedOpenRouterModel, setSelectedOpenRouterModel] = useState(openRouterModel);
  const [apiKey, setApiKey] = useState(openRouterKey || '');

  const handleSave = () => {
    if (provider === 'claude-code') {
      copilotActions.setModel(selectedModel);
    } else {
      copilotActions.setOpenRouterModel(selectedOpenRouterModel);
      if (apiKey !== openRouterKey) {
        copilotActions.setOpenRouterKey(apiKey);
      }
    }
    onOpenChange(false);
  };

  const handleResetProvider = () => {
    copilotActions.resetSetup();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px] bg-background/95 backdrop-blur-xl border-border shadow-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/10">
              <Settings2 className="w-5 h-5 text-primary" />
            </div>
            <div>
              <DialogTitle>Copilot Settings</DialogTitle>
              <DialogDescription>
                Configure your AI assistant.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 mt-4">
          {/* Current Provider */}
          <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border/50">
            <div className="flex items-center gap-2">
              {provider === 'claude-code' ? (
                <Terminal className="w-4 h-4 text-orange-400" />
              ) : (
                <Key className="w-4 h-4 text-violet-400" />
              )}
              <span className="text-sm font-medium">
                {provider === 'claude-code' ? 'Claude Code' : 'OpenRouter'}
              </span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleResetProvider}
              className="h-7 text-xs text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="w-3 h-3 mr-1" />
              Change
            </Button>
          </div>

          {/* Model Selection */}
          {provider === 'claude-code' ? (
            <div className="space-y-2">
              <Label>Model</Label>
              <p className="text-xs text-muted-foreground mb-2">
                Requires <code className="px-1 py-0.5 bg-muted rounded">claude login</code>
              </p>
              <div className="space-y-2">
                {CLAUDE_MODELS.map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setSelectedModel(m.id)}
                      className={cn(
                        'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors',
                        selectedModel === m.id
                          ? 'bg-primary/20 border border-primary/40'
                          : 'bg-muted/50 border border-transparent hover:bg-muted'
                      )}
                    >
                      <div className={cn(
                        'p-1 rounded',
                        selectedModel === m.id ? 'bg-primary/20' : 'bg-muted'
                      )}>
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex-1">
                        <span className="text-sm font-medium">{m.name}</span>
                        <span className="text-xs text-muted-foreground ml-2">{m.description}</span>
                      </div>
                      <div className={cn(
                        'w-3.5 h-3.5 rounded-full border-2',
                        selectedModel === m.id ? 'border-primary bg-primary' : 'border-muted-foreground/50'
                      )}>
                        {selectedModel === m.id && (
                          <div className="w-full h-full rounded-full bg-primary-foreground scale-50" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Model</Label>
                <Select value={selectedOpenRouterModel} onValueChange={setSelectedOpenRouterModel}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {OPENROUTER_MODELS.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>API Key</Label>
                <Input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-or-v1-..."
                  className="font-mono text-sm"
                />
                <p className="text-xs text-muted-foreground">
                  Stored locally in your browser.
                </p>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
