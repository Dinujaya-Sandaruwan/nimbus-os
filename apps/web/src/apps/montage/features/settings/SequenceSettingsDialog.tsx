/**
 * File › New › Sequence and Sequence › Sequence Settings: a sequence's
 * name, frame size, frame rate and audio sample rate, picked from a preset
 * or set one by one. A new sequence also chooses how many tracks it starts
 * with; an existing one keeps its frame rate once it has anything on it.
 */
import { useId, useState } from 'react';

import { putSequence } from '../../shared/edit/sequence';
import { DEFAULT_SEQUENCE, type SequenceSettings } from '../../shared/model/create';
import { getSequence } from '../../shared/model/lookup';
import type { Sequence } from '../../shared/model/types';
import { useMontageStore } from '../../shared/store/store';
import { FRAME_RATES, frameRateLabel, type FrameRate } from '../../shared/time';
import { Dialog, DialogSection, NumberField } from '../../shared/ui/Dialog';
import dialogStyles from '../../shared/ui/Dialog.module.css';
import { Select } from '../../shared/ui/Select';
import {
  addSequence,
  applySettings,
  canChangeRate,
  frameSize,
  nextSequenceName,
  presetFor,
  SAMPLE_RATES,
  SEQUENCE_PRESETS,
} from './sequences';
import styles from './Settings.module.css';

const CUSTOM = 'custom';
const MAX_TRACKS = 32;

const rateId = (rate: FrameRate) => `${String(rate.num)}/${String(rate.den)}`;

function NameField({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const id = useId();
  return (
    <div className={dialogStyles.row}>
      <label htmlFor={id} className={dialogStyles.label}>
        Sequence name
      </label>
      <input
        id={id}
        className={dialogStyles.select}
        value={value}
        spellCheck={false}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </div>
  );
}

interface FormProps {
  settings: SequenceSettings;
  onChange: (settings: SequenceSettings) => void;
  rateLocked: boolean;
}

/** The preset, frame size, frame rate and sample rate fields both dialogs share. */
function SettingsFields({ settings, onChange, rateLocked }: FormProps) {
  const matched = presetFor(settings);
  const set = (patch: Partial<SequenceSettings>) => {
    onChange({ ...settings, ...patch });
  };
  // A preset that would change a fixed rate isn't offered.
  const presets = SEQUENCE_PRESETS.filter(
    (p) => !rateLocked || rateId(p.settings.rate) === rateId(settings.rate),
  );
  const rates = FRAME_RATES.some((r) => rateId(r.rate) === rateId(settings.rate))
    ? FRAME_RATES
    : [...FRAME_RATES, { label: frameRateLabel(settings.rate), rate: settings.rate }];

  return (
    <>
      <Select
        label="Preset"
        value={matched?.id ?? CUSTOM}
        options={[
          ...presets.map((p) => ({ id: p.id, label: p.label })),
          { id: CUSTOM, label: 'Custom' },
        ]}
        onChange={(id) => {
          const picked = SEQUENCE_PRESETS.find((p) => p.id === id);
          if (picked) onChange(picked.settings);
        }}
      />
      <DialogSection title="Video">
        <NumberField
          label="Frame width"
          value={settings.width}
          min={16}
          max={8192}
          step={2}
          unit="pixels"
          onChange={(width) => {
            set({ width });
          }}
        />
        <NumberField
          label="Frame height"
          value={settings.height}
          min={16}
          max={8192}
          step={2}
          unit="pixels"
          onChange={(height) => {
            set({ height });
          }}
        />
        <Select
          label="Frame rate"
          value={rateId(settings.rate)}
          disabled={rateLocked}
          options={rates.map((r) => ({ id: rateId(r.rate), label: `${r.label} fps` }))}
          onChange={(id) => {
            const picked = rates.find((r) => rateId(r.rate) === id);
            if (picked) set({ rate: picked.rate });
          }}
        />
        {rateLocked && (
          <p className={styles.note}>
            The frame rate can’t change once the sequence has clips, markers, captions or marks.
          </p>
        )}
      </DialogSection>
      <DialogSection title="Audio">
        <Select
          label="Sample rate"
          value={String(settings.sampleRate)}
          options={SAMPLE_RATES.map((rate) => ({ id: String(rate), label: `${String(rate)} Hz` }))}
          onChange={(id) => {
            set({ sampleRate: Number(id) });
          }}
        />
      </DialogSection>
    </>
  );
}

const tidy = (settings: SequenceSettings): SequenceSettings => ({
  ...settings,
  width: frameSize(settings.width),
  height: frameSize(settings.height),
});

export function NewSequenceDialog({ onClose }: { onClose: () => void }) {
  const store = useMontageStore();
  const [name, setName] = useState(() => {
    const { project, currentBin } = store.getState();
    return nextSequenceName(project, currentBin);
  });
  // Start from the active sequence's settings, as Premiere remembers the last preset.
  const [settings, setSettings] = useState<SequenceSettings>(() => {
    const { project, activeSequenceId } = store.getState();
    const current = getSequence(project, activeSequenceId);
    if (!current) return DEFAULT_SEQUENCE;
    const { width, height, rate, sampleRate } = current;
    return { width, height, rate, sampleRate };
  });
  const [tracks, setTracks] = useState({ video: 3, audio: 3 });
  const count = (key: 'video' | 'audio') => ({
    value: tracks[key],
    min: 1,
    max: MAX_TRACKS,
    step: 1,
    onChange: (value: number) => {
      setTracks((now) => ({ ...now, [key]: value }));
    },
  });

  const create = () => {
    const state = store.getState();
    const clamp = (n: number) => Math.min(MAX_TRACKS, Math.max(1, Math.round(n)));
    const made = addSequence(
      state.project,
      name.trim() || nextSequenceName(state.project, state.currentBin),
      tidy(settings),
      state.currentBin,
      { video: clamp(tracks.video), audio: clamp(tracks.audio) },
    );
    state.commit('New Sequence', made.project);
    state.openSequence(made.sequence.id);
    onClose();
  };

  return (
    <Dialog title="New Sequence" onOk={create} onCancel={onClose} width={440}>
      <NameField value={name} onChange={setName} />
      <SettingsFields settings={settings} onChange={setSettings} rateLocked={false} />
      <DialogSection title="Tracks">
        <NumberField label="Video tracks" {...count('video')} />
        <NumberField label="Audio tracks" {...count('audio')} />
      </DialogSection>
    </Dialog>
  );
}

function EditSettings({ sequence, onClose }: { sequence: Sequence; onClose: () => void }) {
  const store = useMontageStore();
  const [name, setName] = useState(sequence.name);
  const [settings, setSettings] = useState<SequenceSettings>(() => {
    const { width, height, rate, sampleRate } = sequence;
    return { width, height, rate, sampleRate };
  });

  const save = () => {
    const state = store.getState();
    const current = getSequence(state.project, sequence.id);
    if (current) {
      const next = applySettings(current, name, tidy(settings));
      if (next !== current) {
        state.commit('Sequence Settings', putSequence(state.project, next));
      }
    }
    onClose();
  };

  return (
    <Dialog title="Sequence Settings" onOk={save} onCancel={onClose} width={440}>
      <NameField value={name} onChange={setName} />
      <SettingsFields
        settings={settings}
        onChange={setSettings}
        rateLocked={!canChangeRate(sequence)}
      />
    </Dialog>
  );
}

export function SequenceSettingsDialog({ onClose }: { onClose: () => void }) {
  const store = useMontageStore();
  const [sequence] = useState(() => {
    const { project, activeSequenceId } = store.getState();
    return getSequence(project, activeSequenceId);
  });
  if (!sequence) {
    return (
      <Dialog title="Sequence Settings" onOk={onClose} onCancel={onClose} noCancel>
        Open a sequence to change its settings.
      </Dialog>
    );
  }
  return <EditSettings sequence={sequence} onClose={onClose} />;
}
