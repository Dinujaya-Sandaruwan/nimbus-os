import { useEffect, useState } from 'react';

import { usePrefs } from '../../shared/prefs';
import type { SubtitleView } from '../../shared/subtitleView';

import { cuesAt, spaceSentences, type Cue } from './parse';
import { plannedStack, subtitleBottom } from './placing';
import styles from './Subtitles.module.css';

/** Often enough that a line never looks late, rarely enough to cost nothing. */
const CHECK_MS = 80;

const NO_CUES: Cue[] = [];

export interface SecondLine {
  cues: Cue[];
  language: string | null;
}

interface Props {
  video: HTMLVideoElement | null;
  cues: Cue[];
  delay: number;
  language: string | null;
  /** Another language shown with the first, smaller and above it. */
  second: SecondLine | null;
  view: SubtitleView;
}

const SAMPLES: Record<string, string> = {
  si: 'උපසිරැසි මේ විදිහට පෙනේ',
};

const sampleIn = (language: string | null) =>
  (language ? SAMPLES[language] : undefined) ?? 'Subtitles will look like this';

/** What's being said at the film's current time. */
function useSpoken(video: HTMLVideoElement | null, cues: Cue[], delay: number): string {
  const [text, setText] = useState('');

  useEffect(() => {
    if (!video || cues.length === 0) return undefined;
    const check = () => {
      const showing = cuesAt(cues, video.currentTime - delay);
      setText(showing.map((cue) => cue.text).join('\n'));
    };
    check();
    // The clock of the window showing the film: a floating one stays lively behind a hidden tab.
    const clock = video.ownerDocument.defaultView ?? window;
    const timer = clock.setInterval(check, CHECK_MS);
    return () => clock.clearInterval(timer);
  }, [video, cues, delay]);

  return text;
}

interface Measured {
  width: number;
  height: number;
  stack: number;
}

/** The space lines are placed in and how tall they are, kept up to date as either changes. */
function useMeasured(layer: HTMLElement | null): Measured | null {
  const [measured, setMeasured] = useState<Measured | null>(null);

  useEffect(() => {
    const box = layer?.parentElement;
    if (!layer || !box) return undefined;
    const measure = () => {
      const now = { width: box.clientWidth, height: box.clientHeight, stack: layer.offsetHeight };
      setMeasured((was) =>
        was?.width === now.width && was.height === now.height && was.stack === now.stack
          ? was
          : now,
      );
    };
    measure();
    // From the window showing the lines, which may be a floating one.
    const realm = layer.ownerDocument.defaultView ?? window;
    if (!('ResizeObserver' in realm)) return undefined;
    const observer = new realm.ResizeObserver(measure);
    observer.observe(box);
    observer.observe(layer);
    return () => observer.disconnect();
  }, [layer]);

  return measured;
}

interface LineProps {
  text: string;
  language: string | null;
  second?: boolean;
}

function Line({ text, language, second }: LineProps) {
  return (
    <p
      className={styles.line}
      data-second={second || undefined}
      lang={language ?? undefined}
      dir="auto"
    >
      {text.split('\n').map((line, index) => (
        <span key={index} className={styles.row}>
          {language === 'si' ? spaceSentences(line) : line}
        </span>
      ))}
    </p>
  );
}

/** The current lines over the picture. It's its own element so that their look is ours to set. */
export function SubtitleLayer({ video, cues, delay, language, second, view }: Props) {
  const size = usePrefs((state) => state.subtitleSize);
  const color = usePrefs((state) => state.subtitleColor);
  const backdrop = usePrefs((state) => state.subtitleBackdrop);
  const lift = usePrefs((state) => state.subtitleLift);
  const boxOpacity = usePrefs((state) => state.subtitleBoxOpacity);
  const font = usePrefs((state) => state.subtitleFont);
  const outline = usePrefs((state) => state.subtitleOutline);
  const firstText = useSpoken(video, cues, delay);
  const secondText = useSpoken(video, second?.cues ?? NO_CUES, delay);
  const [layer, setLayer] = useState<HTMLDivElement | null>(null);
  const measured = useMeasured(layer);

  const shown = firstText || (view.sample ? sampleIn(language) : '');
  const shownSecond = second ? secondText || (view.sample ? sampleIn(second.language) : '') : '';
  if (cues.length === 0) return null;
  // The usual height rather than this cue's, so that lines don't move from one cue to the next.
  const bottom =
    measured &&
    subtitleBottom({
      boxHeight: measured.height,
      pictureHeight: view.pictureHeight(measured),
      clearance: view.clearance,
      raise: lift,
      stack: Math.max(measured.stack, plannedStack(measured.height, size, language, second)),
    });
  return (
    <div
      ref={setLayer}
      className={styles.layer}
      data-beside={view.beside || undefined}
      data-peek={view.peeking || undefined}
      data-color={color}
      data-backdrop={backdrop}
      data-font={font}
      data-outline={outline}
      style={
        {
          '--subtitle-size': size,
          ...(bottom === null ? {} : { bottom }),
          '--subtitle-box': boxOpacity,
        } as React.CSSProperties
      }
    >
      {/* Above, so that the first line stays where it is as the second comes and goes. */}
      {shownSecond && <Line text={shownSecond} language={second?.language ?? null} second />}
      {shown && <Line text={shown} language={language} />}
    </div>
  );
}
