/**
 * File › Project Settings: how long stills, generated items and
 * transitions are when they're first placed.
 */
import { useState } from 'react';

import type { ProjectSettings } from '../../shared/model/types';
import { useMontageStore } from '../../shared/store/store';
import { Dialog, DialogSection, NumberField } from '../../shared/ui/Dialog';

const MAX_SECONDS = 3600;

function clampSeconds(value: number): number {
  return Math.min(MAX_SECONDS, Math.max(0.1, Math.round(value * 100) / 100));
}

export function ProjectSettingsDialog({ onClose }: { onClose: () => void }) {
  const store = useMontageStore();
  const [settings, setSettings] = useState<ProjectSettings>(
    () => store.getState().project.settings,
  );
  const field = (key: keyof ProjectSettings) => ({
    value: settings[key],
    min: 0.1,
    max: MAX_SECONDS,
    step: 0.5,
    unit: 'seconds',
    onChange: (value: number) => {
      setSettings((current) => ({ ...current, [key]: value }));
    },
  });

  const save = () => {
    const state = store.getState();
    const next: ProjectSettings = {
      stillDuration: clampSeconds(settings.stillDuration),
      videoTransitionDuration: clampSeconds(settings.videoTransitionDuration),
      audioTransitionDuration: clampSeconds(settings.audioTransitionDuration),
    };
    const old = state.project.settings;
    const changed = (Object.keys(next) as (keyof ProjectSettings)[]).some(
      (key) => next[key] !== old[key],
    );
    if (changed) state.commit('Project Settings', { ...state.project, settings: next });
    onClose();
  };

  return (
    <Dialog title="Project Settings" onOk={save} onCancel={onClose}>
      <DialogSection title="Still images">
        <NumberField label="Default duration" {...field('stillDuration')} />
      </DialogSection>
      <DialogSection title="Transitions">
        <NumberField
          label="Video transition default duration"
          {...field('videoTransitionDuration')}
        />
        <NumberField
          label="Audio transition default duration"
          {...field('audioTransitionDuration')}
        />
      </DialogSection>
    </Dialog>
  );
}
