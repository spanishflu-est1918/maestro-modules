/**
 * Linear OAuth 2.0 Authentication
 * Handles OAuth flow, token exchange, and refresh
 */

import type { LinearOAuthConfig, LinearTokenResponse } from '../types';
import { linearActions, linearSelectors } from '../store';
import { LINEAR_TOKEN_KEY_PREFIX } from '../constants';

// OAuth configuration
// These values are injected at build time via Vite define
// See vite.config.ts for configuration
// Developer registers OAuth app at linear.app/settings/api and sets env vars
declare const __LINEAR_CLIENT_ID__: string;
declare const __LINEAR_CLIENT_SECRET__: string;

export const LINEAR_OAUTH_CONFIG: LinearOAuthConfig = {
  clientId: typeof __LINEAR_CLIENT_ID__ !== 'undefined' ? __LINEAR_CLIENT_ID__ : '',
  clientSecret: typeof __LINEAR_CLIENT_SECRET__ !== 'undefined' ? __LINEAR_CLIENT_SECRET__ : '',
  redirectUri: 'maestro://linear-auth/callback',
  scopes: ['read', 'write', 'issues:create'],
};

const TOKEN_URL = 'https://api.linear.app/oauth/token';
const AUTHORIZE_URL = 'https://linear.app/oauth/authorize';

// State management for OAuth flow
const pendingStates = new Map<string, { spaceId: string; timestamp: number }>();

/**
 * Generate secure random state for OAuth
 */
function generateState(spaceId: string): string {
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  const state = Array.from(randomBytes, byte => byte.toString(16).padStart(2, '0')).join('');

  // Store state with expiry (5 minutes)
  pendingStates.set(state, { spaceId, timestamp: Date.now() + 5 * 60 * 1000 });

  return state;
}

/**
 * Extract spaceId from state and verify it's valid
 */
function validateState(state: string): string | null {
  const pending = pendingStates.get(state);
  if (!pending) return null;
  if (Date.now() > pending.timestamp) {
    pendingStates.delete(state);
    return null;
  }

  pendingStates.delete(state);
  return pending.spaceId;
}

/**
 * Initiate OAuth flow
 * Opens Linear authorization page in system browser
 */
export async function initiateAuth(spaceId: string): Promise<void> {
  const state = generateState(spaceId);

  const authUrl = new URL(AUTHORIZE_URL);
  authUrl.searchParams.set('client_id', LINEAR_OAUTH_CONFIG.clientId);
  authUrl.searchParams.set('redirect_uri', LINEAR_OAUTH_CONFIG.redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', LINEAR_OAUTH_CONFIG.scopes.join(','));
  authUrl.searchParams.set('state', state);

  // Open in system browser
  if (window.electron?.shell) {
    await window.electron.shell.openExternal(authUrl.toString());
  } else {
    window.open(authUrl.toString(), '_blank');
  }
}

/**
 * Exchange authorization code for access token
 */
async function exchangeCodeForTokens(code: string): Promise<LinearTokenResponse> {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: LINEAR_OAUTH_CONFIG.clientId,
      client_secret: LINEAR_OAUTH_CONFIG.clientSecret,
      redirect_uri: LINEAR_OAUTH_CONFIG.redirectUri,
      code,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Token exchange failed: ${error}`);
  }

  return await response.json() as LinearTokenResponse;
}

/**
 * Refresh access token using refresh token
 */
async function refreshAccessToken(refreshToken: string): Promise<LinearTokenResponse> {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: LINEAR_OAUTH_CONFIG.clientId,
      client_secret: LINEAR_OAUTH_CONFIG.clientSecret,
      refresh_token: refreshToken,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Token refresh failed: ${error}`);
  }

  return await response.json() as LinearTokenResponse;
}

/**
 * Handle OAuth callback from Linear
 * Called when user is redirected back to app
 */
export async function handleAuthCallback(code: string, state: string): Promise<string | null> {
  // Validate state and get spaceId
  const spaceId = validateState(state);
  if (!spaceId) {
    throw new Error('Invalid or expired OAuth state');
  }

  try {
    // Exchange code for tokens
    const tokens = await exchangeCodeForTokens(code);

    // Store tokens with connection
    linearActions.setConnection(spaceId, {
      accessToken: tokens.access_token,
      tokenExpiresAt: Date.now() + tokens.expires_in * 1000,
      refreshToken: tokens.refresh_token,
      spaceId,
      connectedAt: Date.now(),
      lastSyncAt: 0,
      // Other fields will be filled in project selection
      workspaceId: '',
      workspaceName: '',
      teamId: '',
      teamKey: '',
      projectId: '',
      projectName: '',
      projectSlug: '',
      viewSettings: {
        groupBy: 'status',
        showCompleted: false,
        myIssuesOnly: false,
        filters: [],
      },
    });

    // Store refresh token securely in keychain
    if (tokens.refresh_token && window.secureStore?.setItem) {
      await window.secureStore.setItem(LINEAR_TOKEN_KEY_PREFIX + spaceId, tokens.refresh_token);
    }

    return spaceId;
  } catch (error) {
    console.error('[Linear OAuth] Failed to handle callback:', error);
    throw error;
  }
}

/**
 * Refresh token if it's about to expire
 * Should be called before making API requests
 */
export async function refreshTokenIfNeeded(spaceId: string): Promise<void> {
  const connection = linearSelectors.getConnection(spaceId);
  if (!connection) return;

  // Refresh if token expires in less than 1 minute
  const shouldRefresh = Date.now() > connection.tokenExpiresAt - 60000;
  if (!shouldRefresh) return;

  if (!connection.refreshToken) {
    // Try to get from secure store
    if (window.secureStore?.getItem) {
      const refreshToken = await window.secureStore.getItem(LINEAR_TOKEN_KEY_PREFIX + spaceId);
      if (refreshToken) {
        connection.refreshToken = refreshToken;
      } else {
        throw new Error('No refresh token available');
      }
    } else {
      throw new Error('No refresh token available');
    }
  }

  try {
    const tokens = await refreshAccessToken(connection.refreshToken);

    linearActions.setConnection(spaceId, {
      accessToken: tokens.access_token,
      tokenExpiresAt: Date.now() + tokens.expires_in * 1000,
      refreshToken: tokens.refresh_token || connection.refreshToken,
    });

    // Update secure store if we got a new refresh token
    if (tokens.refresh_token && window.secureStore?.setItem) {
      await window.secureStore.setItem(LINEAR_TOKEN_KEY_PREFIX + spaceId, tokens.refresh_token);
    }
  } catch (error) {
    console.error('[Linear OAuth] Token refresh failed:', error);
    linearActions.setError(spaceId, 'Session expired. Please reconnect.');
    throw error;
  }
}

/**
 * Revoke tokens and disconnect
 */
export async function disconnectSpace(spaceId: string): Promise<void> {
  // Remove from secure store
  if (window.secureStore?.removeItem) {
    await window.secureStore.removeItem(LINEAR_TOKEN_KEY_PREFIX + spaceId);
  }

  // Remove from store
  linearActions.removeConnection(spaceId);
}
