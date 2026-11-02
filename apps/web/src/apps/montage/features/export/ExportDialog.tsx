/**
 * File › Export › Media (Ctrl+M), as in Premiere's Export Settings: the
 * format and video codec, a size preset, frame rate, quality or bitrate, whether sound goes in and
 * which part of the sequence; then a save panel, or a download to the host
 * computer, and the export runs here with its progress and a Cancel.
 */
import { useEffect, useRef, useState } from 'react';

import { formatBytes } from '@/lib/format';
import { basename } from '@/system/fs/paths';

import { shownCaptionTrack } from '../../shared/edit/captions';
import { exportSequence, pickCodecs, type Codecs } from '../../shared/export/encode';
import {
  defaultSettings,
  estimatedBytes,
  exportFrames,
  exportName,
  FORMATS,
  PRESETS,
  presetSize,
  QUALITIES,
  suggestedBitrate,
  type CodecChoice,
  type ExportFormat,
  type ExportQuality,
  type ExportRange,
  type ExportSettings,
} from '../../shared/export/settings';
import { getSequence } from '../../shared/model/lookup';
import { useMontageStore } from '../../shared/store/store';
import { formatClock, FRAME_RATES, frameRateLabel, framesToSeconds } from '../../shared/time';
import { Dialog, DialogSection, NumberField } from '../../shared/ui/Dialog';
import { Select } from '../../shared/ui/Select';
import {
  chooseExportPath,
  DESTINATIONS,
  downloadExport,
  reportExportError,
  writeExport,
  type ExportDestination,
} from '../../shared/export/files';
import styles from './Export.module.css';
import { TimecodeField } from './TimecodeField';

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

const FORMAT_OPTIONS = (Object.keys(FORMATS) as ExportFormat[]).map((id) => ({
  id,
  label: FORMATS[id].label,
}));
const RATE_OPTIONS = FRAME_RATES.map((r) => ({ id: r.label, label: `${r.label} fps` }));
const BITRATE_OPTIONS = [
  { id: 'quality', label: 'By Quality' },
  { id: 'target', label: 'Target Bitrate' },
] as const;
const MAX_BITRATE = 400;

const RANGE_OPTIONS: { id: ExportRange; label: string }[] = [
  { id: 'entire', label: 'Entire Sequence' },
  { id: 'in-out', label: 'Sequence In/Out' },
  { id: 'custom', label: 'Custom' },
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
  const [destination, setDestination] = useState<ExportDestination>('files');
  const [running, setRunning] = useState<Running | null>(null);
  const mounted = useRef(true);
  const job = useRef<AbortController | null>(null);

  useEffect(() => {
    // Set here as well as in useRef: Strict Mode runs the cleanup once on mount.
    mounted.current = true;
    return () => {
      // Closing the window stops an export that's running.
      mounted.current = false;
      job.current?.abort();
    };
  }, []);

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
  const frames = exportFrames(sequence, settings.range, settings.custom);
  const seconds = frames ? framesToSeconds(frames.to - frames.from, sequence.rate) : 0;
  const video = codecs?.video ? (CODEC_NAMES[codecs.video] ?? codecs.video) : null;
  const audio = codecs?.audio ? (CODEC_NAMES[codecs.audio] ?? codecs.audio) : null;
  const wantsAudio = settings.audio || audioOnly;
  const captioned = Boolean(shownCaptionTrack(sequence)?.captions.length);
  const missing = codecs && ((!audioOnly && !video) || (wantsAudio && !audio));

  const start = async () => {
    const name = exportName(sequence.name, settings.format);
    const path =
      destination === 'files'
        ? await chooseExportPath(windowId, name, format.extension, 'Export Media')
        : null;
    if ((destination === 'files' && !path) || !alive()) return;
    const controller = new AbortController();
    job.current = controller;
    const fileName = path ? basename(path) : name;
    setRunning({ progress: 0, started: performance.now(), controller });
    store.getState().set({ status: `Exporting ${fileName}…` });
    try {
      // The project as it is now; edits made while exporting don't change the file.
      const { project } = store.getState();
      const result = await exportSequence(project, sequence, settings, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (alive()) setRunning((r) => r && { ...r, progress });
        },
      });
      if (path) await writeExport(path, result.data);
      else downloadExport(name, result.data, result.mimeType);
      store.getState().set({ status: `Exported ${fileName}.` });
      onClose();
    } catch (error) {
      store.getState().set({ status: null });
      if (controller.signal.aborted) {
        if (alive()) setRunning(null);
        return;
      }
      if (alive()) setRunning(null);
      await reportExportError(windowId, path ?? name, error);
    }
  };

  if (running) {
    const percent = Math.round(running.progress * 100);
    // Opening sources and the encoder can take seconds before the first frame.
    const starting = running.progress < 0.02;
    return (
      <Dialog
        title={`Exporting ${sequence.name}`}
        onOk={() => undefined}
        onCancel={() => {
          running.controller.abort();
        }}
        okLabel="Export"
        pending
        width={380}
      >
        <div className={styles.progress} role="status">
          <div
            className={styles.bar}
            role="progressbar"
            aria-valuenow={starting ? undefined : percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            {starting ? (
              <div className={styles.fillStarting} />
            ) : (
              <div className={styles.fill} style={{ width: `${String(percent)}%` }} />
            )}
          </div>
          <div className={styles.status}>
            <span>{starting ? 'Preparing…' : `${String(percent)}%`}</span>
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
      okLabel={destination === 'files' ? 'Export…' : 'Export'}
      okDisabled={!frames || !codecs || Boolean(missing)}
      width={420}
    >
      <DialogSection title="Format">
        <Select
          label="Format"
          value={settings.format}
          options={FORMAT_OPTIONS}
          onChange={(next) => {
            change({ format: next, codec: 'auto' });
          }}
        />
        {!audioOnly && (
          <Select<CodecChoice>
            label="Video Codec"
            value={settings.codec}
            options={[
              { id: 'auto', label: 'Automatic' },
              ...format.video.map((id) => {
                const unavailable = codecs !== null && !codecs.encodable.includes(id);
                const name = CODEC_NAMES[id] ?? id;
                return {
                  id,
                  label: unavailable ? `${name} (not in this browser)` : name,
                  disabled: unavailable && id !== settings.codec,
                };
              }),
            ]}
            onChange={(codec) => {
              change({ codec });
            }}
          />
        )}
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
          <Select
            label="Bitrate"
            value={settings.bitrate === null ? 'quality' : 'target'}
            options={BITRATE_OPTIONS}
            onChange={(mode) => {
              change({ bitrate: mode === 'target' ? suggestedBitrate(settings) : null });
            }}
          />
          {settings.bitrate !== null && (
            <NumberField
              label="Target Bitrate"
              value={settings.bitrate}
              min={0.5}
              max={MAX_BITRATE}
              step={0.5}
              unit="Mbps"
              onChange={(bitrate) => {
                change({ bitrate: Math.min(MAX_BITRATE, Math.max(0.1, bitrate)) });
              }}
            />
          )}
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
          {captioned && (
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={settings.captions}
                onChange={(event) => {
                  change({ captions: event.target.checked });
                }}
              />
              Burn In Captions
            </label>
          )}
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
        {settings.range === 'custom' && (
          <>
            <TimecodeField
              label="Start"
              value={settings.custom.from}
              rate={sequence.rate}
              onChange={(from) => {
                change({ custom: { from, to: Math.max(settings.custom.to, from + 1) } });
              }}
            />
            <TimecodeField
              label="End"
              value={settings.custom.to}
              rate={sequence.rate}
              onChange={(to) => {
                change({ custom: { from: Math.min(settings.custom.from, to - 1), to } });
              }}
            />
          </>
        )}
      </DialogSection>
      <DialogSection title="Output">
        <Select
          label="Destination"
          value={destination}
          options={DESTINATIONS}
          onChange={setDestination}
        />
      </DialogSection>
      <p className={styles.summary} aria-label="Summary">
        {!frames
          ? settings.range === 'custom'
            ? 'The custom range is outside the sequence.'
            : 'The sequence is empty.'
          : [
              audioOnly
                ? 'Stereo audio'
                : `${String(settings.width)} × ${String(settings.height)}, ${frameRateLabel(settings.rate)} fps`,
              formatClock(seconds),
              !audioOnly &&
                settings.bitrate !== null &&
                `about ${formatBytes(estimatedBytes(settings.bitrate, seconds))}`,
              !codecs
                ? 'Checking encoders…'
                : [
                    !audioOnly && `Video: ${video ?? 'none'}`,
                    wantsAudio && `Audio: ${audio ?? 'none'}`,
                  ]
                    .filter(Boolean)
                    .join(' · '),
            ]
              .filter(Boolean)
              .join(' · ')}
        {missing && (
          <span className={styles.warning}>
            {' '}
            This browser can’t encode{' '}
            {audioOnly || video
              ? `${format.label} audio`
              : settings.codec === 'auto'
                ? `${format.label} video`
                : `${CODEC_NAMES[settings.codec] ?? settings.codec} video at this size`}
            . Try another format or codec.
          </span>
        )}
      </p>
    </Dialog>
  );
}
