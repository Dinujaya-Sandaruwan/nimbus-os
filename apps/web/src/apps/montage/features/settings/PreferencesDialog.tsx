/**
 * Edit › Preferences, shared by every Montage window: what new projects
 * start with, and Auto Save.
 */
import { useState } from 'react';

import type { ProjectSettings } from '../../shared/model/types';
import { usePreferences, type Preferences } from '../../shared/preferences';
import { Dialog, DialogSection, NumberField } from '../../shared/ui/Dialog';
import dialogStyles from '../../shared/ui/Dialog.module.css';

export function PreferencesDialog({ onClose }: { onClose: () => void }) {
  const [draft, setDraft] = useState<Preferences>(() => {
    const { newProject, autosave, autosaveMinutes, autosaveVersions } = usePreferences.getState();
    return { newProject, autosave, autosaveMinutes, autosaveVersions };
  });
  const change = (patch: Partial<Preferences>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };
  const seconds = (key: keyof ProjectSettings) => ({
    value: draft.newProject[key],
    min: 0.1,
    max: 3600,
    step: 0.5,
    unit: 'seconds',
    onChange: (value: number) => {
      setDraft((current) => ({ ...current, newProject: { ...current.newProject, [key]: value } }));
    },
  });

  return (
    <Dialog
      title="Preferences"
      onOk={() => {
        usePreferences.getState().update(draft);
        onClose();
      }}
      onCancel={onClose}
      width={440}
    >
      <DialogSection title="New Projects">
        <NumberField label="Still image default duration" {...seconds('stillDuration')} />
        <NumberField
          label="Video transition default duration"
          {...seconds('videoTransitionDuration')}
        />
        <NumberField
          label="Audio transition default duration"
          {...seconds('audioTransitionDuration')}
        />
      </DialogSection>
      <DialogSection title="Auto Save">
        <label className={dialogStyles.row}>
          <input
            type="checkbox"
            checked={draft.autosave}
            onChange={(event) => {
              change({ autosave: event.target.checked });
            }}
          />
          Automatically save projects
        </label>
        <NumberField
          label="Save every"
          value={draft.autosaveMinutes}
          min={1}
          max={120}
          step={1}
          unit="minutes"
          onChange={(autosaveMinutes) => {
            change({ autosaveMinutes });
          }}
        />
        <NumberField
          label="Versions to keep"
          value={draft.autosaveVersions}
          min={1}
          max={100}
          step={1}
          onChange={(autosaveVersions) => {
            change({ autosaveVersions });
          }}
        />
      </DialogSection>
    </Dialog>
  );
}
