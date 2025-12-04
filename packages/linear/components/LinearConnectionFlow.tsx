/**
 * Linear Connection Flow - OAuth and project selection UI
 */

import { useState, useEffect, useCallback } from 'react';
import { Loader2, ExternalLink } from 'lucide-react';
import { useLinearStore, linearActions } from '../store';
import { LinearApiClient } from '../api/client';
import type { LinearWorkspace, LinearTeam, LinearProject } from '../types';
import type LinearModule from '../LinearModule';
import { getModule } from '@/lib/maestro-sdk';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

function getLinearModule(): LinearModule | undefined {
  return getModule<LinearModule>('linear');
}

interface LinearConnectionFlowProps {
  spaceId: string;
}

export function LinearConnectionFlow({ spaceId }: LinearConnectionFlowProps) {
  const store = useLinearStore();
  const connection = store.connections[spaceId];
  const isFlowOpen = store.isConnectionFlowOpen && store.connectionFlowSpaceId === spaceId;

  const [step, setStep] = useState<'init' | 'auth' | 'select'>('init');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [workspace, setWorkspace] = useState<LinearWorkspace | null>(null);
  const [teams, setTeams] = useState<LinearTeam[]>([]);
  const [projects, setProjects] = useState<LinearProject[]>([]);

  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');

  // Check if we have a token but haven't selected a project yet
  const hasToken = connection && connection.accessToken && !connection.projectId;

  // Load workspace data when flow opens
  useEffect(() => {
    if (hasToken || isFlowOpen) {
      setStep('select');
      void loadWorkspaceData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only trigger on open state changes
  }, [hasToken, isFlowOpen]);

  const loadWorkspaceData = useCallback(async () => {
    if (!connection?.accessToken) return;

    setLoading(true);
    setError(null);

    try {
      const client = new LinearApiClient(connection.accessToken);

      // Load workspace
      const workspaces = await client.getWorkspaces();
      if (workspaces.length > 0) {
        setWorkspace(workspaces[0]);
      }

      // Load teams
      const teamsData = await client.getTeams();
      setTeams(teamsData);

      // Pre-select first team if available
      if (teamsData.length > 0) {
        setSelectedTeamId(teamsData[0].id);
        await loadProjects(teamsData[0].id, client);
      }
    } catch (err) {
      console.error('[LinearConnectionFlow] Failed to load workspace data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load workspace data');
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- loadProjects defined below
  }, [connection]);

  const loadProjects = useCallback(async (teamId: string, client?: LinearApiClient) => {
    if (!connection?.accessToken) return;

    setLoading(true);
    setError(null);

    try {
      const apiClient = client || new LinearApiClient(connection.accessToken);
      const projectsData = await apiClient.getProjects(teamId);
      setProjects(projectsData);

      // Pre-select first project if available
      if (projectsData.length > 0) {
        setSelectedProjectId(projectsData[0].id);
      }
    } catch (err) {
      console.error('[LinearConnectionFlow] Failed to load projects:', err);
      setError(err instanceof Error ? err.message : 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  }, [connection]);

  const handleTeamChange = useCallback(async (teamId: string) => {
    setSelectedTeamId(teamId);
    setSelectedProjectId('');
    await loadProjects(teamId);
  }, [loadProjects]);

  const handleConnect = useCallback(async () => {
    if (step === 'init') {
      // Initiate OAuth
      try {
        await getLinearModule()?.connectSpace(spaceId);
        setStep('auth');
      } catch (err) {
        console.error('[LinearConnectionFlow] Failed to initiate auth:', err);
        setError('Failed to start Linear connection');
      }
    } else if (step === 'select') {
      // Complete connection with selected project
      if (!selectedTeamId || !selectedProjectId || !workspace) {
        setError('Please select a team and project');
        return;
      }

      const team = teams.find(t => t.id === selectedTeamId);
      const project = projects.find(p => p.id === selectedProjectId);

      if (!team || !project) {
        setError('Invalid team or project selection');
        return;
      }

      try {
        setLoading(true);

        // Update connection with project details
        linearActions.setConnection(spaceId, {
          workspaceId: workspace.id,
          workspaceName: workspace.urlKey,
          teamId: team.id,
          teamKey: team.key,
          projectId: project.id,
          projectName: project.name,
          projectSlug: project.slugId,
        });

        // Load workflow states
        const client = new LinearApiClient(connection.accessToken);
        const states = await client.getTeamStates(team.id);
        linearActions.setStates(team.id, states);

        // Initial sync
        await getLinearModule()?.refreshIssues(spaceId);

        linearActions.closeConnectionFlow();
        setStep('init');
      } catch (err) {
        console.error('[LinearConnectionFlow] Failed to complete connection:', err);
        setError(err instanceof Error ? err.message : 'Failed to complete connection');
      } finally {
        setLoading(false);
      }
    }
  }, [step, spaceId, selectedTeamId, selectedProjectId, workspace, teams, projects, connection]);

  if (step === 'init') {
    return (
      <div className="flex flex-col items-center justify-center p-8 space-y-4">
        <div className="text-center space-y-2">
          <h3 className="text-sm font-medium">Connect Linear</h3>
          <p className="text-xs text-muted-foreground max-w-xs">
            Connect a Linear project to this Space to see and manage issues directly in Maestro.
          </p>
        </div>

        {error && (
          <div className="text-xs text-destructive">{error}</div>
        )}

        <Button onClick={() => void handleConnect()} disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Connecting...
            </>
          ) : (
            <>
              <ExternalLink className="h-4 w-4 mr-2" />
              Connect with Linear
            </>
          )}
        </Button>
      </div>
    );
  }

  if (step === 'auth') {
    return (
      <div className="flex flex-col items-center justify-center p-8 space-y-4">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <div className="text-center space-y-2">
          <h3 className="text-sm font-medium">Authorizing...</h3>
          <p className="text-xs text-muted-foreground max-w-xs">
            Please complete the authorization in your browser.
          </p>
        </div>
      </div>
    );
  }

  if (step === 'select') {
    const selectedTeam = teams.find(t => t.id === selectedTeamId);

    return (
      <div className="flex flex-col p-6 space-y-6">
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Select Project</h3>
          <p className="text-xs text-muted-foreground">
            Choose which Linear project to connect to this Space.
          </p>
        </div>

        {error && (
          <div className="text-xs text-destructive bg-destructive/10 p-3 rounded-md">
            {error}
          </div>
        )}

        {workspace && (
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Workspace</label>
            <div className="text-sm">{workspace.name}</div>
          </div>
        )}

        <div className="space-y-2">
          <label className="text-xs font-medium text-muted-foreground">Team</label>
          <Select value={selectedTeamId} onValueChange={(v) => void handleTeamChange(v)} disabled={loading || teams.length === 0}>
            <SelectTrigger>
              <SelectValue placeholder="Select a team" />
            </SelectTrigger>
            <SelectContent>
              {teams.map(team => (
                <SelectItem key={team.id} value={team.id}>
                  {team.name} ({team.key})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-medium text-muted-foreground">Project</label>
          <Select value={selectedProjectId} onValueChange={setSelectedProjectId} disabled={loading || projects.length === 0}>
            <SelectTrigger>
              <SelectValue placeholder="Select a project" />
            </SelectTrigger>
            <SelectContent>
              {projects.map(project => (
                <SelectItem key={project.id} value={project.id}>
                  {project.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex gap-2 pt-4">
          <Button
            onClick={() => {
              linearActions.closeConnectionFlow();
              setStep('init');
            }}
            variant="outline"
            className="flex-1"
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            onClick={() => void handleConnect()}
            disabled={loading || !selectedTeamId || !selectedProjectId}
            className="flex-1"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Connecting...
              </>
            ) : (
              'Connect'
            )}
          </Button>
        </div>

        {selectedTeam && projects.length === 0 && !loading && (
          <div className="text-xs text-muted-foreground text-center">
            No projects found in {selectedTeam.name}. Create a project in Linear first.
          </div>
        )}
      </div>
    );
  }

  return null;
}
