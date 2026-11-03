/** Lyrics from a .lrc file beside the song: the line being sung lights up, and a click seeks to it. */
import { useEffect, useRef } from 'react';

import { seek, usePlayerStore } from '@/stores/player';

import { activeLine, type Lyrics } from './lrc';
import styles from './LyricsPanel.module.css';

export function LyricsPanel({ lyrics }: { lyrics: Lyrics }) {
  const list = useRef<HTMLDivElement>(null);
  const active = usePlayerStore((s) => (lyrics.timed ? activeLine(lyrics.lines, s.time) : -1));

  useEffect(() => {
    const box = list.current;
    const line = box?.querySelector<HTMLElement>('[data-active]');
    if (!box || !line) return;
    const quiet = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    box.scrollTo?.({
      top: line.offsetTop - box.clientHeight / 2 + line.offsetHeight / 2,
      behavior: quiet ? 'auto' : 'smooth',
    });
  }, [active]);

  if (!lyrics.timed) {
    return (
      <div ref={list} className={styles.lyrics}>
        {lyrics.lines.map((line, index) => (
          <p key={index} className={styles.plain}>
            {line.text || ' '}
          </p>
        ))}
      </div>
    );
  }

  return (
    <div ref={list} className={styles.lyrics}>
      {lyrics.lines.map((line, index) => (
        <button
          key={index}
          type="button"
          className={styles.line}
          data-active={index === active || undefined}
          data-past={index < active || undefined}
          onClick={() => seek(line.time ?? 0)}
        >
          {line.text || '♪'}
        </button>
      ))}
    </div>
  );
}
