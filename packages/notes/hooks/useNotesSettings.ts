/**
 * Notes Settings Hook
 *
 * Hook for accessing and modifying notes settings.
 * Provides both global and per-space settings.
 */

import { useCallback, useMemo } from 'react';
import { useSnapshot } from 'valtio';
import {
  notesStore,
  notesActions,
  type NotesGlobalSettings,
  type NotesSpaceSettings,
  type NotesDisplayMode,
} from '@/stores/notes.store';

export interface NotesSettingsResult {
  /** Global settings */
  globalSettings: NotesGlobalSettings;
  /** Per-space settings (with defaults applied) */
  spaceSettings: NotesSpaceSettings;
  /** Display mode for the current space */
  displayMode: NotesDisplayMode;
  /** Whether embedded view should be shown */
  showEmbedded: boolean;
  /** Whether tab view should be shown */
  showTab: boolean;
  /** Whether notes are visible at all for this space */
  isVisible: boolean;
  /** Update global settings */
  updateGlobalSettings: (updates: Partial<NotesGlobalSettings>) => void;
  /** Update space settings */
  updateSpaceSettings: (updates: Partial<NotesSpaceSettings>) => void;
  /** Check if a note is expanded in embedded view */
  isNoteExpanded: (noteId: string) => boolean;
  /** Toggle a note's expanded state */
  toggleNoteExpanded: (noteId: string) => void;
}

/**
 * Hook for accessing notes settings.
 *
 * @param spaceId - The space to get settings for
 */
export function useNotesSettings(spaceId: string): NotesSettingsResult {
  const snap = useSnapshot(notesStore);

  // Get space settings (with defaults applied)
  const spaceSettings = useMemo(() => {
    const perSpace = snap.settings.perSpace[spaceId];
    if (perSpace) {
      return perSpace as NotesSpaceSettings;
    }
    // Return defaults based on global settings
    return {
      displayMode: snap.settings.global.defaultDisplayMode,
      embeddedExpanded: snap.settings.global.defaultExpandedState,
      expandedNotes: {},
    } as NotesSpaceSettings;
  }, [snap.settings, spaceId]);

  // Derive visibility flags
  const displayMode = spaceSettings.displayMode;
  const showEmbedded = displayMode === 'both' || displayMode === 'embedded';
  const showTab = displayMode === 'both' || displayMode === 'tab';
  const isVisible = displayMode !== 'none';

  // Actions
  const updateGlobalSettings = useCallback((updates: Partial<NotesGlobalSettings>) => {
    notesActions.updateGlobalSettings(updates);
  }, []);

  const updateSpaceSettings = useCallback(
    (updates: Partial<NotesSpaceSettings>) => {
      notesActions.updateSpaceSettings(spaceId, updates);
    },
    [spaceId]
  );

  const isNoteExpanded = useCallback(
    (noteId: string): boolean => {
      return notesActions.isNoteExpanded(spaceId, noteId);
    },
    [spaceId]
  );

  const toggleNoteExpanded = useCallback(
    (noteId: string) => {
      notesActions.toggleNoteExpanded(spaceId, noteId);
    },
    [spaceId]
  );

  return {
    globalSettings: snap.settings.global as NotesGlobalSettings,
    spaceSettings,
    displayMode,
    showEmbedded,
    showTab,
    isVisible,
    updateGlobalSettings,
    updateSpaceSettings,
    isNoteExpanded,
    toggleNoteExpanded,
  };
}

/**
 * Hook for accessing global notes settings only.
 * Useful for settings panels.
 */
export function useNotesGlobalSettings() {
  const snap = useSnapshot(notesStore);

  const updateGlobalSettings = useCallback((updates: Partial<NotesGlobalSettings>) => {
    notesActions.updateGlobalSettings(updates);
  }, []);

  return {
    settings: snap.settings.global as NotesGlobalSettings,
    update: updateGlobalSettings,
  };
}
