import { useCallback, useEffect, useState } from 'react';

import { useLatest } from '@/hooks/useLatest';

import { useSettingsStore } from '@/stores/settings';
import { bindingFor, suspendShortcuts } from '@/system/shortcut-manager';
import {
  DEFAULT_SHORTCUTS,
  eventToKeys,
  formatShortcut,
  normalizeKeys,
  type ShortcutAction,
} from '@/system/shortcuts';

import { Button, Group } from '../controls';
import styles from '../Settings.module.css';

const ACTIONS = Object.keys(DEFAULT_SHORTCUTS) as ShortcutAction[];

/** Waits for the next key combination and reports it (Escape cancels). */
function useRecorder(onKeys: (keys: string | null) => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    suspendShortcuts(true);
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape' && !event.ctrlKey && !event.altKey && !event.metaKey) {
        onKeys(null);
        return;
      }
      const keys = eventToKeys(event);
      // A shortcut needs a modifier unless it is a function key.
      if (!keys || (!/[+]/.test(keys) && !/^F\d+$/.test(keys))) return;
      onKeys(normalizeKeys(keys));
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      suspendShortcuts(false);
    };
  }, [active, onKeys]);
}

export function KeyboardPane() {
  const shortcuts = useSettingsStore((s) => s.shortcuts);
  const update = useSettingsStore((s) => s.update);
  const [recording, setRecording] = useState<ShortcutAction | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const recordingRef = useLatest(recording);

  const onKeys = useCallback(
    (keys: string | null) => {
      const action = recordingRef.current;
      setRecording(null);
      if (!action || !keys) return;
      const current = useSettingsStore.getState().shortcuts;
      const clash = ACTIONS.find((other) => other !== action && bindingFor(other) === keys);
      const next = { ...current, [action]: keys };
      // Taking another action's keys leaves that action without them.
      if (clash) next[clash] = '';
      setConflict(
        clash
          ? `${formatShortcut(keys)} was used for “${DEFAULT_SHORTCUTS[clash].label}”, which now has no shortcut.`
          : null,
      );
      useSettingsStore.getState().update({ shortcuts: next });
    },
    [recordingRef],
  );
  useRecorder(onKeys, recording !== null);

  const customised = Object.keys(shortcuts).length > 0;

  return (
    <>
      <Group
        title="Keyboard Shortcuts"
        footer="Click a shortcut, then press the new keys. Escape cancels."
      >
        {ACTIONS.map((action) => {
          const custom = shortcuts[action];
          const keys = custom ?? DEFAULT_SHORTCUTS[action].keys;
          return (
            <div key={action} className={styles.shortcutRow}>
              <span>{DEFAULT_SHORTCUTS[action].label}</span>
              {custom !== undefined && (
                <button
                  type="button"
                  className={styles.link}
                  onClick={() => {
                    const { [action]: _removed, ...rest } = shortcuts;
                    update({ shortcuts: rest });
                  }}
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                className={styles.keycap}
                data-recording={recording === action || undefined}
                aria-label={`Change the shortcut for ${DEFAULT_SHORTCUTS[action].label}`}
                onClick={() => {
                  setConflict(null);
                  setRecording(recording === action ? null : action);
                }}
              >
                {recording === action ? 'Press keys…' : keys ? formatShortcut(keys) : 'None'}
              </button>
            </div>
          );
        })}
      </Group>
      {conflict && (
        <p className={styles.formError} role="status">
          {conflict}
        </p>
      )}
      <div className={styles.paneFooter}>
        <Button disabled={!customised} onClick={() => update({ shortcuts: {} })}>
          Restore Defaults
        </Button>
      </div>
    </>
  );
}
