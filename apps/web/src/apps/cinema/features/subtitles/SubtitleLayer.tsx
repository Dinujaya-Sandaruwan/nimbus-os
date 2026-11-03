import { useEffect, useState } from 'react';

import { usePrefs } from '../../shared/prefs';
import type { SubtitleView } from '../../shared/subtitleView';

import { cuesAt, spaceSentences, type Cue } from './parse';
import styles from './Subtitles.module.css';

/** Often enough that a line never looks late, rarely enough to cost nothing. */
const CHECK_MS = 80;

interface Props {
  video: HTMLVideoElement | null;
  cues: Cue[];
  delay: number;
  language: string | null;
  view: SubtitleView;
}

const SAMPLES: Record<string, string> = {
  si: 'උපසිරැසි මේ විදිහට පෙනේ',
};

/** The current line over the picture. It's its own element so that its look is ours to set. */
export function SubtitleLayer({ video, cues, delay, language, view }: Props) {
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
    // The clock of the window showing the film: a floating one stays lively behind a hidden tab.
    const clock = video.ownerDocument.defaultView ?? window;
    const timer = clock.setInterval(check, CHECK_MS);
    return () => clock.clearInterval(timer);
  }, [video, cues, delay]);

  const sample = view.sample
    ? ((language ? SAMPLES[language] : undefined) ?? 'Subtitles will look like this')
    : '';
  const shown = text || sample;
  if (cues.length === 0 || !shown) return null;
  return (
    <div
      className={styles.layer}
      data-raised={view.raised || undefined}
      data-beside={view.beside || undefined}
      data-peek={view.peeking || undefined}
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
        {shown.split('\n').map((line, index) => (
          <span key={index} className={styles.row}>
            {language === 'si' ? spaceSentences(line) : line}
          </span>
        ))}
      </p>
    </div>
  );
}
