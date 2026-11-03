import { useEffect, useState } from 'react';

import { usePrefs } from '../../shared/prefs';

import { cuesAt, type Cue } from './parse';
import styles from './Subtitles.module.css';

/** Often enough that a line never looks late, rarely enough to cost nothing. */
const CHECK_MS = 80;

interface Props {
  video: HTMLVideoElement | null;
  cues: Cue[];
  delay: number;
  language: string | null;
  /** The controls are showing, so lines sit above them. */
  raised: boolean;
}

/** The current line over the picture. It's its own element so that its look is ours to set. */
export function SubtitleLayer({ video, cues, delay, language, raised }: Props) {
  const size = usePrefs((state) => state.subtitleSize);
  const color = usePrefs((state) => state.subtitleColor);
  const backdrop = usePrefs((state) => state.subtitleBackdrop);
  const lift = usePrefs((state) => state.subtitleLift);
  const [text, setText] = useState('');

  useEffect(() => {
    if (!video || cues.length === 0) return undefined;
    const check = () => {
      const showing = cuesAt(cues, video.currentTime - delay);
      setText(showing.map((cue) => cue.text).join('\n'));
    };
    check();
    const timer = setInterval(check, CHECK_MS);
    return () => clearInterval(timer);
  }, [video, cues, delay]);

  if (cues.length === 0 || !text) return null;
  return (
    <div
      className={styles.layer}
      data-raised={raised || undefined}
      data-color={color}
      data-backdrop={backdrop}
      style={
        {
          '--subtitle-size': size,
          '--subtitle-lift': `${lift * 100}cqh`,
        } as React.CSSProperties
      }
    >
      <p className={styles.line} lang={language ?? undefined} dir="auto">
        {text.split('\n').map((line, index) => (
          <span key={index} className={styles.row}>
            {line}
          </span>
        ))}
      </p>
    </div>
  );
}
