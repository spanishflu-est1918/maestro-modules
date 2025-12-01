/**
 * Copilot Setup Drawer
 *
 * First-time configuration for choosing provider:
 * - Claude Code (requires `claude login`)
 * - OpenRouter (requires API key + model selection)
 *
 * Uses FamilyDrawer for smooth, app-like drawer experience.
 */

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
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
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from '@/components/ui/command';
import { copilotActions, useCopilotStore } from '../lib/copilot.store';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Sparkles,
  Key,
  Terminal,
  ExternalLink,
  Check,
  ArrowLeft,
  Loader2,
  Cpu,
  Zap,
  Crown,
} from 'lucide-react';

// OpenRouter model info
interface OpenRouterModel {
  id: string;
  name: string;
  description?: string;
  context_length?: number;
  pricing?: {
    prompt: string;
    completion: string;
  };
  top_provider?: {
    max_completion_tokens?: number;
  };
}

// Popular models to show at top
const POPULAR_MODELS = [
  'anthropic/claude-sonnet-4',
  'anthropic/claude-3.5-sonnet',
  'openai/gpt-4o',
  'openai/gpt-4o-mini',
  'google/gemini-2.0-flash-001',
  'deepseek/deepseek-chat',
  'meta-llama/llama-3.3-70b-instruct',
];

interface CopilotSetupDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete: () => void;
}

export function CopilotSetupDrawer({ open, onOpenChange, onComplete }: CopilotSetupDrawerProps) {
  const { isConfigured, provider, openRouterKey } = useCopilotStore();
  
  // Keep API key in ref at parent level so it persists across view changes
  const tempApiKeyRef = useRef(openRouterKey || '');

  const defaultView = useMemo(() => {
    if (!isConfigured) return 'choose';
    if (provider === 'openrouter') return 'openrouter-model';
    return 'choose';
  }, [isConfigured, provider]);

  return (
    <FamilyDrawerRoot open={open} onOpenChange={onOpenChange} defaultView={defaultView}>
      <FamilyDrawerPortal>
        <FamilyDrawerOverlay />
        <FamilyDrawerContent>
          <FamilyDrawerAnimatedWrapper>
            <FamilyDrawerAnimatedContent>
              <SetupViews onComplete={onComplete} tempApiKeyRef={tempApiKeyRef} />
            </FamilyDrawerAnimatedContent>
          </FamilyDrawerAnimatedWrapper>
        </FamilyDrawerContent>
      </FamilyDrawerPortal>
    </FamilyDrawerRoot>
  );
}

function SetupViews({ onComplete, tempApiKeyRef }: { onComplete: () => void; tempApiKeyRef: React.MutableRefObject<string> }) {
  const { view, setView } = useFamilyDrawer();
  const { openRouterModel } = useCopilotStore();
  
  const getTempApiKey = () => tempApiKeyRef.current;
  const setTempApiKey = (key: string) => {
    tempApiKeyRef.current = key;
  };

  if (view === 'openrouter-key') {
    return (
      <OpenRouterKeyView
        initialKey={getTempApiKey()}
        onComplete={async (key) => {
          try {
            console.log('[SetupViews] Saving key immediately, length:', key.length);
            // Save key to keychain RIGHT NOW, before navigating
            await copilotActions.setOpenRouterKey(key);
            setTempApiKey(key);
            setView('openrouter-model');
          } catch (err) {
            console.error('[SetupViews] Failed to save key:', err);
            alert('Failed to save API key: ' + (err instanceof Error ? err.message : String(err)));
          }
        }}
        onBack={() => setView('choose')}
      />
    );
  }

  if (view === 'openrouter-model') {
    return (
      <OpenRouterModelView
        apiKey={getTempApiKey()}
        initialModel={openRouterModel}
        onComplete={async (model) => {
          try {
            const apiKey = getTempApiKey();
            console.log('[CopilotSetupDrawer] Starting setup with model:', model);
            console.log('[CopilotSetupDrawer] tempApiKey:', apiKey ? `present (length: ${apiKey.length})` : 'MISSING!');
            await copilotActions.completeSetup('openrouter', {
              openRouterKey: apiKey,
              openRouterModel: model,
            });
            console.log('[CopilotSetupDrawer] Setup completed successfully');
            onComplete();
          } catch (err) {
            console.error('[CopilotSetupDrawer] Setup failed:', err);
            alert('Failed to save settings: ' + (err instanceof Error ? err.message : String(err)));
          }
        }}
        onBack={() => setView('openrouter-key')}
      />
    );
  }

  return (
    <ChooseProviderView onComplete={onComplete} onSelectOpenRouter={() => setView('openrouter-key')} />
  );
}

function ChooseProviderView({
  onComplete,
  onSelectOpenRouter,
}: {
  onComplete: () => void;
  onSelectOpenRouter: () => void;
}) {
  const handleSelectClaudeCode = async () => {
    await copilotActions.completeSetup('claude-code');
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

function OpenRouterKeyView({ 
  initialKey,
  onComplete, 
  onBack 
}: { 
  initialKey: string;
  onComplete: (key: string) => Promise<void>; 
  onBack: () => void 
}) {
  const [apiKey, setApiKey] = useState(initialKey);

  const handleContinue = () => {
    if (!apiKey.trim()) return;
    onComplete(apiKey.trim());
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
        description="Stored securely in your OS keychain, never shared"
      />

      <div className="space-y-3">
        <Input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="sk-or-v1-..."
          className="font-mono text-sm bg-muted/50 h-12"
          onKeyDown={(e) => e.key === 'Enter' && handleContinue()}
        />

        <a
          href="https://openrouter.ai/keys"
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-1 text-xs text-primary hover:underline"
        >
          Get an API key <ExternalLink className="w-3 h-3" />
        </a>

        <Button onClick={handleContinue} disabled={!apiKey.trim()} className="w-full h-12 text-base rounded-full">
          Continue
          <ArrowLeft className="w-4 h-4 ml-2 rotate-180" />
        </Button>
      </div>

      <FamilyDrawerClose />
    </div>
  );
}

function OpenRouterModelView({
  apiKey,
  initialModel,
  onComplete,
  onBack,
}: {
  apiKey: string;
  initialModel?: string;
  onComplete: (model: string) => Promise<void>;
  onBack: () => void;
}) {
  const [models, setModels] = useState<OpenRouterModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedModel, setSelectedModel] = useState<string | null>(initialModel || null);
  
  // Import store and drawer context at the top
  const copilotStore = useCopilotStore();
  const { onOpenChange } = useFamilyDrawer();

  // Fetch models from OpenRouter
  useEffect(() => {
    async function fetchModels() {
      try {
        setLoading(true);
        setError(null);
        const response = await fetch('https://openrouter.ai/api/v1/models', {
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
        });

        if (!response.ok) {
          throw new Error('Failed to fetch models');
        }

        const data = await response.json();
        setModels(data.data || []);
      } catch (err) {
        console.error('Failed to fetch OpenRouter models:', err);
        setError('Failed to load models. Check your API key.');
      } finally {
        setLoading(false);
      }
    }

    fetchModels();
  }, [apiKey]);

  // Organize models: popular first, then rest
  const organizedModels = useMemo(() => {
    const popular: OpenRouterModel[] = [];
    const others: OpenRouterModel[] = [];

    for (const model of models) {
      if (POPULAR_MODELS.includes(model.id)) {
        popular.push(model);
      } else {
        others.push(model);
      }
    }

    // Sort popular by predefined order
    popular.sort((a, b) => POPULAR_MODELS.indexOf(a.id) - POPULAR_MODELS.indexOf(b.id));

    // Sort others alphabetically
    others.sort((a, b) => a.name.localeCompare(b.name));

    return { popular, others };
  }, [models]);

  // Filter by search
  const filteredOthers = useMemo(() => {
    if (!search) return organizedModels.others.slice(0, 20);
    const q = search.toLowerCase();
    return organizedModels.others.filter(
      (m) => m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)
    );
  }, [organizedModels.others, search]);

  const handleSelect = (modelId: string) => {
    setSelectedModel(modelId);
  };

  const handleComplete = async () => {
    if (selectedModel) {
      await onComplete(selectedModel);
    }
  };

  const getModelName = (model: OpenRouterModel) => {
    // Use name if available, otherwise format the ID
    return model.name || model.id.split('/').pop() || model.id;
  };

  const getProvider = (modelId: string) => {
    return modelId.split('/')[0] || 'unknown';
  };

  const getTierIcon = (modelId: string) => {
    if (modelId.includes('gpt-4o-mini') || modelId.includes('flash') || modelId.includes('haiku')) {
      return <Zap className="w-3 h-3 text-emerald-400" />;
    }
    if (modelId.includes('opus') || modelId.includes('gpt-4o') || modelId.includes('sonnet-4')) {
      return <Crown className="w-3 h-3 text-amber-400" />;
    }
    return <Cpu className="w-3 h-3 text-muted-foreground" />;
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
            <Cpu className="w-7 h-7 text-violet-400" />
          </div>
        }
        title="Choose a Model"
        description="Select which AI model to use"
      />

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : error ? (
        <div className="text-center py-8">
          <p className="text-sm text-destructive">{error}</p>
          <Button variant="ghost" size="sm" className="mt-2" onClick={onBack}>
            Go back
          </Button>
        </div>
      ) : (
        <>
          <Command className="rounded-xl border bg-muted/30">
            <CommandInput placeholder="Search models..." value={search} onValueChange={setSearch} />
            <CommandList className="max-h-[280px]">
              <CommandEmpty>No models found</CommandEmpty>

              {organizedModels.popular.length > 0 && (
                <CommandGroup heading="Popular">
                  {organizedModels.popular.map((model) => (
                    <CommandItem
                      key={model.id}
                      value={model.id}
                      onSelect={() => handleSelect(model.id)}
                      className="flex items-center gap-3 py-2.5 cursor-pointer"
                    >
                      <div
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                          selectedModel === model.id
                            ? 'border-primary bg-primary'
                            : 'border-muted-foreground/30'
                        }`}
                      >
                        {selectedModel === model.id && <Check className="w-3 h-3 text-primary-foreground" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          {getTierIcon(model.id)}
                          <span className="font-medium truncate">{getModelName(model)}</span>
                        </div>
                        <span className="text-xs text-muted-foreground">{getProvider(model.id)}</span>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {filteredOthers.length > 0 && (
                <CommandGroup heading={search ? 'Results' : 'All Models'}>
                  {filteredOthers.map((model) => (
                    <CommandItem
                      key={model.id}
                      value={model.id}
                      onSelect={() => handleSelect(model.id)}
                      className="flex items-center gap-3 py-2.5 cursor-pointer"
                    >
                      <div
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                          selectedModel === model.id
                            ? 'border-primary bg-primary'
                            : 'border-muted-foreground/30'
                        }`}
                      >
                        {selectedModel === model.id && <Check className="w-3 h-3 text-primary-foreground" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          {getTierIcon(model.id)}
                          <span className="font-medium truncate">{getModelName(model)}</span>
                        </div>
                        <span className="text-xs text-muted-foreground">{getProvider(model.id)}</span>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
            </CommandList>
          </Command>

          <Button
            onClick={handleComplete}
            disabled={!selectedModel}
            className="w-full h-12 text-base rounded-full"
          >
            <Check className="w-4 h-4 mr-2" />
            Complete Setup
          </Button>
        </>
      )}

      <FamilyDrawerClose />
    </div>
  );
}
