/**
 * File › Export › Media (Ctrl+M), as in Premiere's Export Settings: the
 * format, a size preset, frame rate, quality, whether sound goes in and
 * which part of the sequence; then a save panel, and the export runs here
 * with its progress and a Cancel.
 */
import { useEffect, useId, useRef, useState } from 'react';

import { exportSequence, pickCodecs, type Codecs } from '../../shared/export/encode';
import {
  defaultSettings,
  exportFrames,
  exportName,
  FORMATS,
  PRESETS,
  presetSize,
  QUALITIES,
  type ExportFormat,
  type ExportQuality,
  type ExportRange,
  type ExportSettings,
} from '../../shared/export/settings';
import { getSequence } from '../../shared/model/lookup';
import { useMontageStore } from '../../shared/store/store';
import { formatClock, FRAME_RATES, frameRateLabel, framesToSeconds } from '../../shared/time';
import { Dialog, DialogSection } from '../../shared/ui/Dialog';
import dialogStyles from '../../shared/ui/Dialog.module.css';
import { chooseExportPath, reportExportError, writeExport } from './actions';
import styles from './Export.module.css';

const CODEC_NAMES: Record<string, string> = {
  avc: 'H.264',
  hevc: 'HEVC',
  vp9: 'VP9',
  vp8: 'VP8',
  av1: 'AV1',
  aac: 'AAC',
  opus: 'Opus',
  'pcm-s16': '16-bit PCM',
};

interface SelectProps<T extends string> {
  label: string;
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}

function Select<T extends string>({ label, value, options, onChange, disabled }: SelectProps<T>) {
  const id = useId();
  return (
    <div className={dialogStyles.row}>
      <label htmlFor={id} className={dialogStyles.label}>
        {label}
      </label>
      <select
        id={id}
        className={styles.select}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          const next = options.find((o) => o.id === event.target.value);
          if (next) onChange(next.id);
        }}
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

const FORMAT_OPTIONS = (Object.keys(FORMATS) as ExportFormat[]).map((id) => ({
  id,
  label: FORMATS[id].label,
}));
const RATE_OPTIONS = FRAME_RATES.map((r) => ({ id: r.label, label: `${r.label} fps` }));
const RANGE_OPTIONS: { id: ExportRange; label: string }[] = [
  { id: 'entire', label: 'Entire Sequence' },
  { id: 'in-out', label: 'Sequence In/Out' },
];

interface Running {
  progress: number;
  started: number;
  controller: AbortController;
}

function remaining({ progress, started }: Running): string {
  if (progress < 0.02) return 'Estimating…';
  const left = ((performance.now() - started) / 1000) * ((1 - progress) / progress);
  return `${formatClock(left)} left`;
}

export function ExportDialog({ onClose, windowId }: { onClose: () => void; windowId: string }) {
  const store = useMontageStore();
  const [sequence] = useState(() => {
    const { project, activeSequenceId } = store.getState();
    return getSequence(project, activeSequenceId);
  });
  const [settings, setSettings] = useState<ExportSettings | null>(
    () => sequence && defaultSettings(sequence),
  );
  const [preset, setPreset] = useState('match');
  const [picked, setPicked] = useState<{ settings: ExportSettings; codecs: Codecs } | null>(null);
  const [running, setRunning] = useState<Running | null>(null);
  const mounted = useRef(true);
  const job = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      // Closing the window stops an export that's running.
      mounted.current = false;
      job.current?.abort();
    },
    [],
  );

  useEffect(() => {
    if (!settings || !sequence) return;
    let live = true;
    void pickCodecs(settings, sequence.sampleRate).then((codecs) => {
      if (live) setPicked({ settings, codecs });
    });
    return () => {
      live = false;
    };
  }, [settings, sequence]);

  if (!sequence || !settings) {
    return (
      <Dialog title="Export Settings" onOk={onClose} onCancel={onClose} okDisabled>
        <p className={styles.summary}>Open a sequence to export it.</p>
      </Dialog>
    );
  }

  const codecs = picked?.settings === settings ? picked.codecs : null;
  /** False once the dialog has closed; read afresh after each wait. */
  const alive = () => mounted.current;
  const change = (patch: Partial<ExportSettings>) => {
    setSettings({ ...settings, ...patch });
  };
  const format = FORMATS[settings.format];
  const audioOnly = settings.format === 'wav';
  const frames = exportFrames(sequence, settings.range);
  const seconds = frames ? framesToSeconds(frames.to - frames.from, sequence.rate) : 0;
  const video = codecs?.video ? (CODEC_NAMES[codecs.video] ?? codecs.video) : null;
  const audio = codecs?.audio ? (CODEC_NAMES[codecs.audio] ?? codecs.audio) : null;
  const wantsAudio = settings.audio || audioOnly;
  const missing = codecs && ((!audioOnly && !video) || (wantsAudio && !audio));

  const start = async () => {
    const path = await chooseExportPath(
      windowId,
      exportName(sequence.name, settings.format),
      format.extension,
      'Export Media',
    );
    if (!path || !alive()) return;
    const controller = new AbortController();
    job.current = controller;
    setRunning({ progress: 0, started: performance.now(), controller });
    try {
      // The project as it is now; edits made while exporting don't change the file.
      const { project } = store.getState();
      const result = await exportSequence(project, sequence, settings, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (alive()) setRunning((r) => r && { ...r, progress });
        },
      });
      await writeExport(path, result.data);
      onClose();
    } catch (error) {
      if (controller.signal.aborted) {
        if (alive()) setRunning(null);
        return;
      }
      if (alive()) setRunning(null);
      await reportExportError(windowId, path, error);
    }
  };

  if (running) {
    const percent = Math.round(running.progress * 100);
    return (
      <Dialog
        title={`Exporting ${sequence.name}`}
        onOk={() => undefined}
        onCancel={() => {
          running.controller.abort();
        }}
        okLabel="Export"
        okDisabled
        width={380}
      >
        <div className={styles.progress} role="status">
          <div
            className={styles.bar}
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className={styles.fill} style={{ width: `${String(percent)}%` }} />
          </div>
          <div className={styles.status}>
            <span>{percent}%</span>
            <span>{remaining(running)}</span>
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      title="Export Settings"
      onOk={() => void start()}
      onCancel={onClose}
      okLabel="Export…"
      okDisabled={!frames || !codecs || Boolean(missing)}
      width={420}
    >
      <DialogSection title="Format">
        <Select
          label="Format"
          value={settings.format}
          options={FORMAT_OPTIONS}
          onChange={(next) => {
            change({ format: next });
          }}
        />
        <Select<ExportQuality>
          label="Quality"
          value={settings.quality}
          options={QUALITIES}
          disabled={audioOnly}
          onChange={(quality) => {
            change({ quality });
          }}
        />
      </DialogSection>
      {!audioOnly && (
        <DialogSection title="Video">
          <Select
            label="Preset"
            value={preset}
            options={PRESETS.map((p) => ({ id: p.id, label: p.label }))}
            onChange={(id) => {
              const chosen = PRESETS.find((p) => p.id === id);
              if (!chosen) return;
              setPreset(id);
              change(presetSize(chosen, sequence));
            }}
          />
          <Select
            label="Frame Rate"
            value={frameRateLabel(settings.rate)}
            options={
              RATE_OPTIONS.some((o) => o.id === frameRateLabel(settings.rate))
                ? RATE_OPTIONS
                : [
                    { id: frameRateLabel(settings.rate), label: frameRateLabel(settings.rate) },
                    ...RATE_OPTIONS,
                  ]
            }
            onChange={(label) => {
              const rate = FRAME_RATES.find((r) => r.label === label)?.rate;
              if (rate) change({ rate });
            }}
          />
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={settings.audio}
              onChange={(event) => {
                change({ audio: event.target.checked });
              }}
            />
            Export Audio
          </label>
        </DialogSection>
      )}
      <DialogSection title="Source Range">
        <Select
          label="Range"
          value={settings.range}
          options={RANGE_OPTIONS}
          onChange={(range) => {
            change({ range });
          }}
        />
      </DialogSection>
      <p className={styles.summary} aria-label="Summary">
        {!frames
          ? 'The sequence is empty.'
          : [
              audioOnly
                ? 'Stereo audio'
                : `${String(settings.width)} × ${String(settings.height)}, ${frameRateLabel(settings.rate)} fps`,
              formatClock(seconds),
              !codecs
                ? 'Checking encoders…'
                : [
                    !audioOnly && `Video: ${video ?? 'none'}`,
                    wantsAudio && `Audio: ${audio ?? 'none'}`,
                  ]
                    .filter(Boolean)
                    .join(' · '),
            ].join(' · ')}
        {missing && (
          <span className={styles.warning}>
            {' '}
            This browser can’t encode {format.label} {audioOnly || video ? 'audio' : 'video'}. Try
            another format.
          </span>
        )}
      </p>
    </Dialog>
  );
}
