/**
 * Workflow Drawer
 * 
 * FamilyDrawer-based configuration UI for workflow steps.
 * Views:
 * - list: Shows all steps with edit/delete
 * - add-step: Choose step type
 * - edit-step: Configure step details
 */

import React, { useState, useMemo, createContext, useContext, useEffect } from 'react';
import {
  FamilyDrawerRoot,
  FamilyDrawerTrigger,
  FamilyDrawerContent,
  FamilyDrawerAnimatedWrapper,
  FamilyDrawerAnimatedContent,
  FamilyDrawerViewContent,
  useFamilyDrawer,
} from '@/components/ui/family-drawer';
import { 
  Play, Plus, Trash2, GripVertical, Container, Terminal, KeyRound, 
  ChevronLeft, Settings2, ArrowRight 
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useWorkflow } from './hooks/useWorkflow';
import type { WorkflowStep, DockerStepConfig, TerminalStepConfig } from '@/types';
import { getAllStepTypes } from './step-registry';
import { useStopPropagation } from '@/hooks/useStopPropagation';

// Context to pass spaceId to view components without recreating render functions
const WorkflowDrawerContext = createContext<string>('');
const useWorkflowDrawerContext = () => useContext(WorkflowDrawerContext);

interface WorkflowDrawerProps {
  spaceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// =============================================================================
// Step List View
// =============================================================================

function StepListView() {
  const spaceId = useWorkflowDrawerContext();
  const { setView } = useFamilyDrawer();
  const { getWorkflow, removeStep } = useWorkflow();
  const steps = getWorkflow(spaceId);
  
  const getStepIcon = (type: string) => {
    switch (type) {
      case 'docker': return <Container className="w-4 h-4" />;
      case 'terminal': return <Terminal className="w-4 h-4" />;
      case 'terminal-interactive': return <KeyRound className="w-4 h-4" />;
      default: return <Settings2 className="w-4 h-4" />;
    }
  };

  // Get the onOpenChange from context to close drawer
  const handleDone = () => {
    // Dispatch a custom event to close the drawer
    window.dispatchEvent(new CustomEvent('workflow-drawer:close'));
  };
  
  return (
    <div className="p-4">
      <header className="flex items-center justify-between mb-4 pb-3 border-b border-border">
        <h2 className="text-lg font-semibold">Workflow</h2>
        <button
          onClick={handleDone}
          className="px-3 py-1.5 text-sm font-medium text-primary-foreground bg-primary rounded-lg hover:bg-primary/90 transition-colors"
        >
          Done
        </button>
      </header>
      
      {steps.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-muted-foreground text-sm mb-4">
            No workflow steps configured yet.
          </p>
          <button
            onClick={() => setView('add-step')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add First Step
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {steps.map((step, index) => (
            <div
              key={step.id}
              className="flex items-center gap-2 p-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors group"
            >
              <GripVertical className="w-4 h-4 text-muted-foreground cursor-grab" />
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <div className="text-muted-foreground">
                  {getStepIcon(step.type)}
                </div>
                <span className="text-sm truncate">{step.name}</span>
                {step.dependsOn && step.dependsOn.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    (after {step.dependsOn.length})
                  </span>
                )}
              </div>
              <button
                onClick={() => {
                  // Store step ID in sessionStorage for edit view
                  sessionStorage.setItem('orchestrator-edit-step', step.id);
                  setView('edit-step');
                }}
                className="p-1 text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <Settings2 className="w-4 h-4" />
              </button>
              <button
                onClick={() => removeStep(spaceId, step.id)}
                className="p-1 text-muted-foreground hover:text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          
          <button
            onClick={() => setView('add-step')}
            className="flex items-center gap-2 w-full p-2 rounded-lg border border-dashed border-border hover:border-primary/50 hover:bg-white/5 transition-colors text-muted-foreground hover:text-foreground"
          >
            <Plus className="w-4 h-4" />
            <span className="text-sm">Add Step</span>
          </button>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Add Step View
// =============================================================================

function AddStepView() {
  const { setView } = useFamilyDrawer();
  const stepTypes = getAllStepTypes();
  
  const getIcon = (iconName: string) => {
    switch (iconName) {
      case 'Container': return <Container className="w-6 h-6" />;
      case 'Terminal': return <Terminal className="w-6 h-6" />;
      case 'KeyRound': return <KeyRound className="w-6 h-6" />;
      default: return <Settings2 className="w-6 h-6" />;
    }
  };
  
  const handleSelect = (type: string) => {
    // Store selected type for the edit view
    sessionStorage.setItem('orchestrator-new-step-type', type);
    sessionStorage.removeItem('orchestrator-edit-step');
    setView('edit-step');
  };
  
  return (
    <div className="p-4">
      <header className="flex items-center gap-2 mb-4 pb-3 border-b border-border">
        <button
          onClick={() => setView('list')}
          className="p-1 hover:bg-white/10 rounded transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-semibold">Add Step</h2>
      </header>
      
      <div className="grid gap-3">
        {stepTypes.map((stepType) => (
          <button
            key={stepType.type}
            onClick={() => handleSelect(stepType.type)}
            className="flex items-center gap-4 p-4 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-left"
          >
            <div className="p-2 rounded-lg bg-white/10">
              {getIcon(stepType.icon)}
            </div>
            <div className="flex-1">
              <div className="font-medium">{stepType.name}</div>
              <div className="text-sm text-muted-foreground">
                {stepType.type === 'docker' && 'Start or manage Docker containers'}
                {stepType.type === 'terminal' && 'Run a command in a new terminal'}
                {stepType.type === 'terminal-interactive' && 'Command that needs user input'}
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-muted-foreground" />
          </button>
        ))}
      </div>
    </div>
  );
}

// =============================================================================
// Edit Step View
// =============================================================================

function EditStepView() {
  const spaceId = useWorkflowDrawerContext();
  const { setView } = useFamilyDrawer();
  const { getWorkflow, addStep, updateStep } = useWorkflow();
  const steps = getWorkflow(spaceId);
  const stopPropagation = useStopPropagation();
  
  const editStepId = sessionStorage.getItem('orchestrator-edit-step');
  const newStepType = sessionStorage.getItem('orchestrator-new-step-type');
  
  const existingStep = editStepId ? steps.find(s => s.id === editStepId) : null;
  const isNew = !existingStep;
  const stepType = existingStep?.type ?? newStepType ?? 'terminal';
  
  const [name, setName] = useState(existingStep?.name ?? '');
  const [config, setConfig] = useState<DockerStepConfig | TerminalStepConfig>(
    existingStep?.config ?? getDefaultConfig(stepType)
  );
  const [dependsOn, setDependsOn] = useState<string[]>(existingStep?.dependsOn ?? []);
  
  const handleSave = () => {
    if (isNew) {
      addStep(spaceId, {
        name: name || getDefaultName(stepType),
        type: stepType as 'docker' | 'terminal' | 'terminal-interactive',
        config,
        dependsOn: dependsOn.length > 0 ? dependsOn : undefined,
      });
    } else {
      updateStep(spaceId, editStepId!, {
        name: name || getDefaultName(stepType),
        config,
        dependsOn: dependsOn.length > 0 ? dependsOn : undefined,
      });
    }
    
    sessionStorage.removeItem('orchestrator-edit-step');
    sessionStorage.removeItem('orchestrator-new-step-type');
    setView('list');
  };
  
  // Other steps that can be dependencies (exclude self)
  const availableDeps = steps.filter(s => s.id !== editStepId);
  
  return (
    <div className="p-4">
      <header className="flex items-center gap-2 mb-4 pb-3 border-b border-border">
        <button
          onClick={() => {
            sessionStorage.removeItem('orchestrator-edit-step');
            sessionStorage.removeItem('orchestrator-new-step-type');
            setView('list');
          }}
          className="p-1 hover:bg-white/10 rounded transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-semibold">
          {isNew ? 'New Step' : 'Edit Step'}
        </h2>
      </header>
      
      <div className="space-y-4">
        {/* Name */}
        <div>
          <label className="block text-sm font-medium mb-1.5">Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onPointerDown={stopPropagation}
            onKeyDown={stopPropagation}
            placeholder={getDefaultName(stepType)}
            className="w-full px-3 py-2 bg-white/5 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>
        
        {/* Type-specific config */}
        {stepType === 'docker' && (
          <DockerConfigForm
            config={config as DockerStepConfig}
            onChange={(c) => setConfig(c)}
          />
        )}
        
        {(stepType === 'terminal' || stepType === 'terminal-interactive') && (
          <TerminalConfigForm
            config={config as TerminalStepConfig}
            onChange={(c) => setConfig(c)}
          />
        )}
        
        {/* Dependencies */}
        {availableDeps.length > 0 && (
          <div>
            <label className="block text-sm font-medium mb-1.5">Run after</label>
            <div className="space-y-1">
              {availableDeps.map((dep) => (
                <label
                  key={dep.id}
                  className="flex items-center gap-2 p-2 rounded-lg hover:bg-white/5 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={dependsOn.includes(dep.id)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setDependsOn([...dependsOn, dep.id]);
                      } else {
                        setDependsOn(dependsOn.filter(d => d !== dep.id));
                      }
                    }}
                    onPointerDown={stopPropagation}
                    className="rounded border-border"
                  />
                  <span className="text-sm">{dep.name}</span>
                </label>
              ))}
            </div>
          </div>
        )}
        
        {/* Save button */}
        <button
          onClick={handleSave}
          className="w-full py-2 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors"
        >
          {isNew ? 'Add Step' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
}

// =============================================================================
// Config Forms
// =============================================================================

function DockerConfigForm({
  config,
  onChange,
}: {
  config: DockerStepConfig;
  onChange: (config: DockerStepConfig) => void;
}) {
  const [containers, setContainers] = useState<string[]>([]);
  const [images, setImages] = useState<string[]>([]);
  const stopPropagation = useStopPropagation();

  useEffect(() => {
    window.maestro.orchestrator.listDockerContainers().then(setContainers);
    window.maestro.orchestrator.listDockerImages().then(setImages);
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium mb-1.5">Action</label>
        <select
          value={config.action}
          onChange={(e) => onChange({ ...config, action: e.target.value as DockerStepConfig['action'] })}
          onPointerDown={stopPropagation}
          onKeyDown={stopPropagation}
          className="w-full px-3 py-2 bg-white/5 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
        >
          <option value="ensure-daemon">Ensure Docker is running</option>
          <option value="start">Start container</option>
          <option value="stop">Stop container</option>
          <option value="run">Run new container</option>
        </select>
      </div>
      
      {(config.action === 'start' || config.action === 'stop') && (
        <div>
          <label className="block text-sm font-medium mb-1.5">Container name</label>
          <input
            type="text"
            list="container-list"
            value={config.container ?? ''}
            onChange={(e) => onChange({ ...config, container: e.target.value })}
            onPointerDown={stopPropagation}
            onKeyDown={stopPropagation}
            placeholder="e.g., test-pg"
            className="w-full px-3 py-2 bg-white/5 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
          <datalist id="container-list">
            {containers.map(c => <option key={c} value={c} />)}
          </datalist>
        </div>
      )}

      {config.action === 'run' && (
        <>
          <div>
            <label className="block text-sm font-medium mb-1.5">Container Name</label>
            <input
              type="text"
              value={config.container ?? ''}
              onChange={(e) => onChange({ ...config, container: e.target.value })}
              onPointerDown={stopPropagation}
              onKeyDown={stopPropagation}
              placeholder="e.g., my-app-db"
              className="w-full px-3 py-2 bg-white/5 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Image</label>
            <input
              type="text"
              list="image-list"
              value={config.image ?? ''}
              onChange={(e) => onChange({ ...config, image: e.target.value })}
              onPointerDown={stopPropagation}
              onKeyDown={stopPropagation}
              placeholder="e.g., postgres:15"
              className="w-full px-3 py-2 bg-white/5 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
            <datalist id="image-list">
              {images.map(img => <option key={img} value={img} />)}
            </datalist>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Ports (e.g., 8080:80)</label>
            <input
              type="text"
              value={config.ports?.join(', ') ?? ''}
              onChange={(e) => onChange({ 
                ...config, 
                ports: e.target.value.split(',').map(s => s.trim()).filter(Boolean) 
              })}
              onPointerDown={stopPropagation}
              onKeyDown={stopPropagation}
              placeholder="8080:80, 3000:3000"
              className="w-full px-3 py-2 bg-white/5 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Environment (KEY=value)</label>
            <textarea
              value={config.env?.join('\n') ?? ''}
              onChange={(e) => onChange({ 
                ...config, 
                env: e.target.value.split('\n').map(s => s.trim()).filter(Boolean) 
              })}
              onPointerDown={stopPropagation}
              onKeyDown={stopPropagation}
              placeholder="POSTGRES_PASSWORD=secret"
              rows={3}
              className="w-full px-3 py-2 bg-white/5 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 font-mono"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="remove-container"
              checked={config.remove ?? false}
              onChange={(e) => onChange({ ...config, remove: e.target.checked })}
              onPointerDown={stopPropagation}
              className="rounded border-border"
            />
            <label htmlFor="remove-container" className="text-sm">Auto-remove on exit (--rm)</label>
          </div>
        </>
      )}
    </div>
  );
}

function TerminalConfigForm({
  config,
  onChange,
}: {
  config: TerminalStepConfig;
  onChange: (config: TerminalStepConfig) => void;
}) {
  const stopPropagation = useStopPropagation();

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium mb-1.5">Command</label>
        <input
          type="text"
          value={config.command ?? ''}
          onChange={(e) => onChange({ ...config, command: e.target.value })}
          onPointerDown={stopPropagation}
          onKeyDown={stopPropagation}
          placeholder="e.g., npm run dev"
          className="w-full px-3 py-2 bg-white/5 border border-border rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/50"
        />
      </div>
      
      <div>
        <label className="block text-sm font-medium mb-1.5">Working directory</label>
        <input
          type="text"
          value={config.cwd ?? ''}
          onChange={(e) => onChange({ ...config, cwd: e.target.value })}
          onPointerDown={stopPropagation}
          onKeyDown={stopPropagation}
          placeholder="e.g., ~/projects/myapp (optional)"
          className="w-full px-3 py-2 bg-white/5 border border-border rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/50"
        />
        <p className="text-xs text-muted-foreground mt-1">
          Leave empty to use connected repo path
        </p>
      </div>
      
      <div>
        <label className="block text-sm font-medium mb-1.5">Tab name</label>
        <input
          type="text"
          value={config.name ?? ''}
          onChange={(e) => onChange({ ...config, name: e.target.value })}
          onPointerDown={stopPropagation}
          onKeyDown={stopPropagation}
          placeholder="e.g., Backend (optional)"
          className="w-full px-3 py-2 bg-white/5 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
        />
      </div>
    </div>
  );
}

// =============================================================================
// Helpers
// =============================================================================

function getDefaultConfig(type: string): DockerStepConfig | TerminalStepConfig {
  switch (type) {
    case 'docker':
      return { action: 'start', container: '' };
    case 'terminal':
    case 'terminal-interactive':
      return { command: '' };
    default:
      return { command: '' };
  }
}

function getDefaultName(type: string): string {
  switch (type) {
    case 'docker': return 'Docker';
    case 'terminal': return 'Terminal';
    case 'terminal-interactive': return 'Interactive';
    default: return 'Step';
  }
}

// =============================================================================
// Main Drawer Component
// =============================================================================

// Static views object - components get spaceId from context
const VIEWS = {
  list: StepListView,
  'add-step': AddStepView,
  'edit-step': EditStepView,
};

export function WorkflowDrawer({ spaceId, open, onOpenChange }: WorkflowDrawerProps) {
  // Listen for close event from Done button
  useEffect(() => {
    const handleClose = () => onOpenChange(false);
    window.addEventListener('workflow-drawer:close', handleClose);
    return () => window.removeEventListener('workflow-drawer:close', handleClose);
  }, [onOpenChange]);

  return (
    <WorkflowDrawerContext.Provider value={spaceId}>
      <FamilyDrawerRoot
        views={VIEWS}
        defaultView="list"
        open={open}
        onOpenChange={onOpenChange}
      >
        <FamilyDrawerContent>
          <FamilyDrawerAnimatedWrapper>
            <FamilyDrawerAnimatedContent>
              <FamilyDrawerViewContent />
            </FamilyDrawerAnimatedContent>
          </FamilyDrawerAnimatedWrapper>
        </FamilyDrawerContent>
      </FamilyDrawerRoot>
    </WorkflowDrawerContext.Provider>
  );
}

