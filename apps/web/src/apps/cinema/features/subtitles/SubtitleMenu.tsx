import { Check, FolderOpen, Minus, Plus, RotateCcw, Upload } from 'lucide-react';
import { useRef } from 'react';

import { showOpenDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';

import {
  isPlainSubtitles,
  PLAIN_SUBTITLES,
  usePrefs,
  type SubtitleBackdrop,
  type SubtitleColor,
  type SubtitleFont,
  type SubtitleOutline,
} from '../../shared/prefs';

import { delayLabel, isSubtitleFile } from './tracks';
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

const FONTS: { id: SubtitleFont; label: string; language?: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'serif', label: 'Serif' },
  { id: 'sinhala', label: 'සිංහල', language: 'si' },
];

const OUTLINES: { id: SubtitleOutline; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'thin', label: 'Thin' },
  { id: 'thick', label: 'Thick' },
];

interface StepperProps {
  label: string;
  value: string;
  onLess: () => void;
  onMore: () => void;
  disabled?: boolean;
}

function Stepper({ label, value, onLess, onMore, disabled }: StepperProps) {
  return (
    <div className={styles.setting} data-off={disabled || undefined}>
      <span>{label}</span>
      <div className={styles.stepper}>
        <button type="button" aria-label={`${label}: less`} disabled={disabled} onClick={onLess}>
          <Minus size={13} />
        </button>
        <output>{value}</output>
        <button type="button" aria-label={`${label}: more`} disabled={disabled} onClick={onMore}>
          <Plus size={13} />
        </button>
      </div>
    </div>
  );
}

interface ChoiceRowProps {
  label: string;
  checked: boolean;
  busy?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

function ChoiceRow({ label, checked, busy, disabled, onClick }: ChoiceRowProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-busy={busy}
      disabled={disabled}
      className={styles.row}
      onClick={onClick}
    >
      <span className={styles.tick}>
        {busy ? <span className={styles.spinner} /> : checked && <Check size={14} />}
      </span>
      {label}
    </button>
  );
}

interface Props {
  subtitles: SubtitlesState;
  windowId: string;
}

/** Which subtitles show and how they look. */
export function SubtitleMenu({ subtitles, windowId }: Props) {
  const {
    sources,
    active,
    loading,
    second,
    secondLoading,
    delay,
    problem,
    select,
    selectSecond,
    setDelay,
    addFile,
    addPath,
  } = subtitles;
  const size = usePrefs((state) => state.subtitleSize);
  const color = usePrefs((state) => state.subtitleColor);
  const backdrop = usePrefs((state) => state.subtitleBackdrop);
  const lift = usePrefs((state) => state.subtitleLift);
  const boxOpacity = usePrefs((state) => state.subtitleBoxOpacity);
  const font = usePrefs((state) => state.subtitleFont);
  const outline = usePrefs((state) => state.subtitleOutline);
  const update = usePrefs((state) => state.update);
  const plain = usePrefs(isPlainSubtitles) && delay === 0;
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
      <div role="radiogroup" aria-label="Subtitles" className={styles.list}>
        <ChoiceRow label="Off" checked={active === null} onClick={() => select(null)} />
        {sources.map((source) => (
          <ChoiceRow
            key={source.id}
            label={source.label}
            checked={active?.id === source.id}
            busy={loading === source.id}
            onClick={() => select(source)}
          />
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
      {sources.length > 1 && (
        <>
          <hr />
          <h3>Second language</h3>
          <div role="radiogroup" aria-label="Second language" className={styles.list}>
            <ChoiceRow
              label="Off"
              checked={second === null}
              disabled={active === null}
              onClick={() => selectSecond(null)}
            />
            {sources.map((source) => (
              <ChoiceRow
                key={source.id}
                label={source.label}
                checked={second?.id === source.id}
                busy={secondLoading === source.id}
                disabled={active === null || active.id === source.id}
                onClick={() => selectSecond(source)}
              />
            ))}
          </div>
        </>
      )}

      <hr />
      <Stepper
        label="Timing"
        value={delayLabel(delay)}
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
      <Stepper
        label="Box"
        value={`${Math.round(boxOpacity * 100)}%`}
        disabled={backdrop !== 'box'}
        onLess={() => update({ subtitleBoxOpacity: Math.max(0.1, boxOpacity - 0.1) })}
        onMore={() => update({ subtitleBoxOpacity: Math.min(1, boxOpacity + 0.1) })}
      />
      <div className={styles.setting}>
        <span>Outline</span>
        <div className={styles.segments}>
          {OUTLINES.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={outline === id}
              onClick={() => update({ subtitleOutline: id })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.setting}>
        <span>Font</span>
        <div className={styles.segments}>
          {FONTS.map(({ id, label, language }) => (
            <button
              key={id}
              type="button"
              lang={language}
              aria-pressed={font === id}
              onClick={() => update({ subtitleFont: id })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.actions}>
        <button
          type="button"
          disabled={plain}
          onClick={() => {
            update(PLAIN_SUBTITLES);
            setDelay(0);
          }}
        >
          <RotateCcw size={12} /> Reset
        </button>
      </div>
    </div>
  );
}
