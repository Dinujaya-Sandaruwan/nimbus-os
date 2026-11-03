/** The strip that takes the place of the bottom bar while a book is read aloud. */
import { Check, ChevronUp, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { usePrefs } from '../../shared/prefs';
import { IconButton } from '../../shared/ui';
import { useDelayed } from '../../shared/usePending';

import styles from './ReadAloud.module.css';
import type { useReadAloud } from './useReadAloud';
import type { Download } from './voice/neural';
import { rankedSystemVoices, speechAvailable } from './voice/system';
import { NATURAL_VOICES, naturalVoice, naturalVoiceSpeaks } from './voice/voices';

const RATES = [0.8, 1, 1.15, 1.3, 1.5, 1.75, 2];

const MB = 1_000_000;

type Aloud = ReturnType<typeof useReadAloud>;

function DockMenu({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = () => {
      setOpen(false);
    };
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', key, true);
    // A click into the book lands in another document, and shows up here as losing focus.
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('blur', close);
    };
  }, [open]);
  return (
    <div className={styles.menuRoot} ref={root}>
      <button
        type="button"
        className={styles.menuButton}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${value}`}
        title={label}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <span>{value}</span>
        <ChevronUp size={12} className={styles.menuCaret} />
      </button>
      {open && (
        <div className={styles.menu} role="menu" aria-label={label}>
          {children(() => {
            setOpen(false);
          })}
        </div>
      )}
    </div>
  );
}

function MenuRow({
  checked,
  detail,
  onSelect,
  children,
}: {
  checked: boolean;
  detail?: string;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" role="menuitemradio" aria-checked={checked} className={styles.menuRow} onClick={onSelect}>
      <span className={styles.menuCheck}>{checked && <Check size={13} strokeWidth={2.5} />}</span>
      <span className={styles.menuName}>{children}</span>
      {detail && <span className={styles.menuDetail}>{detail}</span>}
    </button>
  );
}

function useSystemVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!speechAvailable()) return;
    const load = () => {
      setVoices(speechSynthesis.getVoices());
    };
    const timer = setTimeout(load, 0);
    speechSynthesis.addEventListener('voiceschanged', load);
    return () => {
      clearTimeout(timer);
      speechSynthesis.removeEventListener('voiceschanged', load);
    };
  }, []);
  return voices;
}

/** System voices put their language and maker in their names, which a menu can do without. */
function shortName(name: string): string {
  return name.replace(/^(Google|Microsoft)\s+/, '').replace(/\s*\(.*\)$/, '').replace(/\s+-\s+.*$/, '');
}

function VoiceMenu({ aloud, language }: { aloud: Aloud; language: string }) {
  const natural = usePrefs((state) => state.naturalVoice);
  const system = usePrefs((state) => state.speechVoice);
  const set = usePrefs((state) => state.set);
  const voices = useSystemVoices();
  const ranked = rankedSystemVoices(voices, language);
  const chosenSystem = voices.find((voice) => voice.voiceURI === system);
  const value =
    aloud.engine === 'natural'
      ? naturalVoice(natural).name
      : chosenSystem
        ? shortName(chosenSystem.name)
        : 'System voice';
  const offerNatural = naturalVoiceSpeaks(language);
  return (
    <DockMenu label="Voice" value={value}>
      {(close) => (
        <>
          {offerNatural && (
            <>
              <div className={styles.menuHeading}>Natural voices</div>
              {NATURAL_VOICES.map((voice) => (
                <MenuRow
                  key={voice.id}
                  checked={aloud.engine === 'natural' && natural === voice.id}
                  detail={voice.accent}
                  onSelect={() => {
                    close();
                    set({ speechEngine: 'natural', naturalVoice: voice.id });
                    aloud.controller.chooseEngine();
                  }}
                >
                  {voice.name}
                </MenuRow>
              ))}
            </>
          )}
          {speechAvailable() && (
            <>
              <div className={styles.menuHeading}>System voices</div>
              <MenuRow
                checked={aloud.engine === 'system' && !chosenSystem}
                detail="Automatic"
                onSelect={() => {
                  close();
                  set({ speechEngine: 'system', speechVoice: null });
                  aloud.controller.chooseEngine();
                }}
              >
                Best available
              </MenuRow>
              {ranked.map((voice) => (
                <MenuRow
                  key={voice.voiceURI}
                  checked={aloud.engine === 'system' && system === voice.voiceURI}
                  detail={voice.lang}
                  onSelect={() => {
                    close();
                    set({ speechEngine: 'system', speechVoice: voice.voiceURI });
                    aloud.controller.chooseEngine();
                  }}
                >
                  {shortName(voice.name)}
                </MenuRow>
              ))}
            </>
          )}
        </>
      )}
    </DockMenu>
  );
}

function SpeedMenu({ aloud }: { aloud: Aloud }) {
  const rate = usePrefs((state) => state.speechRate);
  const set = usePrefs((state) => state.set);
  return (
    <DockMenu label="Speed" value={`${String(rate)}×`}>
      {(close) =>
        RATES.map((value) => (
          <MenuRow
            key={value}
            checked={rate === value}
            onSelect={() => {
              close();
              set({ speechRate: value });
              aloud.controller.restart();
            }}
          >
            {value}×
          </MenuRow>
        ))
      }
    </DockMenu>
  );
}

function downloadText({ loaded, total }: Download): string {
  if (total <= 0 || loaded >= total) return 'Preparing natural voice…';
  return `Downloading natural voice · ${String(Math.floor((loaded / total) * 100))}% of ${String(Math.round(total / MB))} MB`;
}

function statusOf(aloud: Aloud): string {
  if (aloud.download) return downloadText(aloud.download);
  if (aloud.phase === 'preparing') return aloud.engine === 'natural' ? 'Preparing natural voice…' : 'Preparing…';
  if (aloud.paused) return 'Paused';
  if (aloud.phase === 'waiting') return 'Preparing the next sentence…';
  return 'Reading aloud';
}

export function ReadAloudDock({ aloud, language }: { aloud: Aloud; language: string }) {
  const { controller, download, phase, paused } = aloud;
  const set = usePrefs((state) => state.set);
  const busy = useDelayed(phase !== 'speaking' && !paused);
  const preparing = phase === 'preparing';
  const fraction = download && download.total > 0 ? Math.min(1, download.loaded / download.total) : null;
  return (
    <footer className={styles.dock} role="group" aria-label="Read aloud">
      {preparing && (
        <div
          className={styles.progress}
          role="progressbar"
          aria-label="Preparing the voice"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={fraction === null ? undefined : Math.round(fraction * 100)}
          data-unknown={fraction === null || fraction >= 1 || undefined}
        >
          <span style={fraction === null ? undefined : { transform: `scaleX(${String(fraction)})` }} />
        </div>
      )}
      <div className={styles.transport}>
        <IconButton
          label="Previous sentence"
          disabled={preparing}
          onClick={() => {
            controller.skip(-1);
          }}
        >
          <SkipBack size={14} />
        </IconButton>
        <IconButton
          label={paused ? 'Resume' : 'Pause'}
          busy={busy}
          disabled={preparing}
          onClick={controller.togglePause}
        >
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </IconButton>
        <IconButton
          label="Next sentence"
          disabled={preparing}
          onClick={() => {
            controller.skip(1);
          }}
        >
          <SkipForward size={14} />
        </IconButton>
      </div>
      <div className={styles.status} aria-live="polite" data-notice={aloud.notice ? true : undefined}>
        <span className={styles.statusText} title={aloud.notice ?? undefined}>
          {aloud.notice ?? statusOf(aloud)}
        </span>
        {download && speechAvailable() && (
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => {
              set({ speechEngine: 'system' });
              controller.chooseEngine();
            }}
          >
            Use system voice
          </button>
        )}
      </div>
      <VoiceMenu aloud={aloud} language={language} />
      <SpeedMenu aloud={aloud} />
      <IconButton label="Stop reading aloud" onClick={controller.stop}>
        <X size={15} />
      </IconButton>
    </footer>
  );
}
