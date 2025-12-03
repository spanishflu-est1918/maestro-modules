/**
 * What's Next Embedded View
 *
 * Displays an editable "what's next" bubble in the SpaceCard header.
 * Shows the current focus/next action for the space.
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { cn } from '@/lib/utils';
import { useSpacesStore } from '@/stores/spaces.store';
import { useWhatsNextStore, whatsNextActions } from './store';
import type { SpaceWidgetProps } from '@/lib/maestro-sdk/types';

export function WhatsNextEmbedded({ spaceId }: SpaceWidgetProps) {
  const { spaces } = useSpacesStore();
  const whatsNextState = useWhatsNextStore();
  const space = spaces[spaceId];

  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState<string>('');
  const inputRef = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);

  const value = whatsNextState.next[spaceId] ?? null;
  const accentColor = space?.color;

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleSave = useCallback(() => {
    const trimmed = editValue.trim();
    whatsNextActions.setNext(spaceId, trimmed || null);
    setIsEditing(false);
    savingRef.current = false;
  }, [editValue, spaceId]);

  const handleCancel = useCallback(() => {
    setEditValue(value || '');
    setIsEditing(false);
    savingRef.current = false;
  }, [value]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        savingRef.current = true;
        handleSave();
        inputRef.current?.blur();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        savingRef.current = true;
        handleCancel();
        inputRef.current?.blur();
      }
    },
    [handleSave, handleCancel]
  );

  const handleBlur = useCallback(() => {
    if (!savingRef.current) {
      handleSave();
    }
  }, [handleSave]);

  if (!space) return null;

  const isEmpty = !value;
  const textColor = accentColor || 'var(--foreground)';

  return (
    <div
      className={cn('flex items-center gap-2 w-full px-3 py-1.5 cursor-text')}
      style={{
        background: accentColor ? `${accentColor}12` : 'rgba(255,255,255,0.03)',
        borderLeft: accentColor ? `2px solid ${accentColor}50` : '2px solid rgba(255,255,255,0.15)',
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (!isEditing) {
          setEditValue(value || '');
          setIsEditing(true);
        }
      }}
    >
      <span className="text-xs font-medium" style={{ color: textColor }}>
        →
      </span>

      <input
        ref={inputRef}
        data-space-next-input={spaceId}
        type="text"
        value={isEditing ? editValue : value || ''}
        onChange={(e) => setEditValue(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          setEditValue(value || '');
          setIsEditing(true);
        }}
        onBlur={handleBlur}
        className="flex-1 bg-transparent text-xs font-medium outline-none min-w-0 uppercase tracking-wide"
        style={{
          color: isEmpty && !isEditing ? 'var(--muted-foreground)' : textColor,
          opacity: isEmpty && !isEditing ? 0.6 : 1,
        }}
        placeholder="What's next?"
      />

      {isEmpty && !isEditing && (
        <span className="w-1.5 h-1.5 rounded-full bg-red-500/50 shrink-0" />
      )}
    </div>
  );
}
