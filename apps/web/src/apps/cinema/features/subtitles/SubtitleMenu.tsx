import { Check, FolderOpen, Minus, Plus, Upload } from 'lucide-react';
import { useRef } from 'react';

import { showOpenDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';

import { usePrefs, type SubtitleBackdrop, type SubtitleColor } from '../../shared/prefs';

import { isSubtitleFile } from './tracks';
import styles from './Subtitles.module.css';
import type { SubtitlesState } from './useSubtitles';

const COLORS: { id: SubtitleColor; label: string }[] = [
  { id: 'white', label: 'White' },
  { id: 'yellow', label: 'Yellow' },
  { id: 'cyan', label: 'Cyan' },
];

const BACKDROPS: { id: SubtitleBackdrop; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'shadow', label: 'Shadow' },
  { id: 'box', label: 'Box' },
];

interface StepperProps {
  label: string;
  value: string;
  onLess: () => void;
  onMore: () => void;
}

function Stepper({ label, value, onLess, onMore }: StepperProps) {
  return (
    <div className={styles.setting}>
      <span>{label}</span>
      <div className={styles.stepper}>
        <button type="button" aria-label={`${label}: less`} onClick={onLess}>
          <Minus size={13} />
        </button>
        <output>{value}</output>
        <button type="button" aria-label={`${label}: more`} onClick={onMore}>
          <Plus size={13} />
        </button>
      </div>
    </div>
  );
}

interface Props {
  subtitles: SubtitlesState;
  windowId: string;
}

/** Which subtitles show and how they look. */
export function SubtitleMenu({ subtitles, windowId }: Props) {
  const { sources, active, loading, delay, problem, select, setDelay, addFile, addPath } =
    subtitles;
  const size = usePrefs((state) => state.subtitleSize);
  const color = usePrefs((state) => state.subtitleColor);
  const backdrop = usePrefs((state) => state.subtitleBackdrop);
  const lift = usePrefs((state) => state.subtitleLift);
  const update = usePrefs((state) => state.update);
  const input = useRef<HTMLInputElement>(null);

  const chooseInMachine = async () => {
    // The dialog opens on the desktop, which a full-screen player covers.
    if (document.fullscreenElement) await document.exitFullscreen();
    const path = await showOpenDialog({
      windowId,
      title: 'Choose Subtitles',
      directory: `${fs.home()}/Videos/Subtitles`,
      accept: (entry) => isSubtitleFile(entry.name),
    });
    if (path) addPath(path);
  };

  return (
    <div className={styles.menu}>
      <h3>Subtitles</h3>
      <div role="radiogroup" aria-label="Subtitles" className={styles.list}>
        <button
          type="button"
          role="radio"
          aria-checked={active === null}
          className={styles.row}
          onClick={() => select(null)}
        >
          <span className={styles.tick}>{active === null && <Check size={14} />}</span>
          Off
        </button>
        {sources.map((source) => (
          <button
            key={source.id}
            type="button"
            role="radio"
            aria-checked={active?.id === source.id}
            aria-busy={loading === source.id}
            className={styles.row}
            onClick={() => select(source)}
          >
            <span className={styles.tick}>
              {loading === source.id ? (
                <span className={styles.spinner} />
              ) : (
                active?.id === source.id && <Check size={14} />
              )}
            </span>
            {source.label}
          </button>
        ))}
      </div>
      {problem && <p className={styles.problem}>{problem}</p>}
      {/* Whichever row is picked, so the rows above don't move under the pointer. */}
      {sources.some((source) => source.machine) && (
        <p className={styles.note}>
          A machine translation can be rough. A file a person wrote is better: drop one on the
          player.
        </p>
      )}
      <div className={styles.actions}>
        <button type="button" onClick={() => input.current?.click()}>
          <Upload size={13} /> From Computer
        </button>
        <button type="button" onClick={() => void chooseInMachine()}>
          <FolderOpen size={13} /> From Files
        </button>
        <input
          ref={input}
          type="file"
          hidden
          accept=".srt,.vtt,.ass,.ssa"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void addFile(file);
            event.target.value = '';
          }}
        />
      </div>

      <hr />
      <Stepper
        label="Timing"
        value={`${delay > 0 ? '+' : ''}${delay.toFixed(2)} s`}
        onLess={() => setDelay(delay - 0.25)}
        onMore={() => setDelay(delay + 0.25)}
      />
      <Stepper
        label="Size"
        value={`${Math.round(size * 100)}%`}
        onLess={() => update({ subtitleSize: Math.max(0.5, size - 0.1) })}
        onMore={() => update({ subtitleSize: Math.min(2.5, size + 0.1) })}
      />
      <Stepper
        label="Height"
        value={`${Math.round(lift * 100)}%`}
        onLess={() => update({ subtitleLift: Math.max(0, lift - 0.02) })}
        onMore={() => update({ subtitleLift: Math.min(0.4, lift + 0.02) })}
      />
      <div className={styles.setting}>
        <span>Colour</span>
        <div className={styles.segments}>
          {COLORS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={color === id}
              onClick={() => update({ subtitleColor: id })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.setting}>
        <span>Behind</span>
        <div className={styles.segments}>
          {BACKDROPS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={backdrop === id}
              onClick={() => update({ subtitleBackdrop: id })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
