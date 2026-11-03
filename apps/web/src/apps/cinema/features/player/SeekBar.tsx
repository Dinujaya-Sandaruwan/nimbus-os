import { useEffect, useRef, useState } from 'react';

import { pictureUrl, previewAt, sheetPath, type FilmMeta } from '../../shared/film';
import { chapterAt, clock } from '../../shared/time';

import { setTime } from './media';
import styles from './Player.module.css';
import type { LoopRange } from './keys';

/** A fast drag asks for fewer seeks than the pointer moves, or the decoder falls behind. */
const SEEK_EVERY_MS = 150;

interface Props {
  video: HTMLVideoElement | null;
  path: string | null;
  meta: FilmMeta | null;
  time: number;
  duration: number;
  bufferedTo: number;
  loop: LoopRange;
  onScrub: (active: boolean) => void;
  /** The preview picture came up or went, over where a subtitle would be. */
  onPeek: (active: boolean) => void;
}

/** Keeps the sheets of small pictures as they're first wanted, for the film showing. */
function useSheet(path: string | null, wanted: number | null): string | undefined {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const asked = useRef(new Set<string>());
  const made = useRef<string[]>([]);

  useEffect(() => {
    const seen = asked.current;
    const owned = made.current;
    return () => {
      for (const url of owned) URL.revokeObjectURL(url);
      owned.length = 0;
      seen.clear();
    };
  }, [path]);

  const key = `${path}#${wanted}`;
  useEffect(() => {
    if (!path || wanted === null || asked.current.has(key)) return;
    asked.current.add(key);
    void pictureUrl(sheetPath(path, wanted)).then((url) => {
      if (!url) return;
      made.current.push(url);
      setUrls((known) => ({ ...known, [key]: url }));
    });
  }, [path, wanted, key]);

  return urls[key];
}

/** The timeline: drag to scrub, hover to see a picture from that moment. */
export function SeekBar({
  video,
  path,
  meta,
  time,
  duration,
  bufferedTo,
  loop,
  onScrub,
  onPeek,
}: Props) {
  const track = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ time: number; x: number } | null>(null);
  const [scrub, setScrub] = useState<number | null>(null);
  const lastSeek = useRef(0);

  const timeAtPointer = (clientX: number): { time: number; x: number } => {
    const box = track.current?.getBoundingClientRect();
    if (!box) return { time: 0, x: 0 };
    const x = Math.min(box.width, Math.max(0, clientX - box.left));
    return { time: box.width > 0 ? (x / box.width) * duration : 0, x };
  };

  const seekTo = (to: number, force: boolean) => {
    if (!video) return;
    const now = performance.now();
    if (!force && now - lastSeek.current < SEEK_EVERY_MS) return;
    lastSeek.current = now;
    setTime(video, to);
  };

  const shown = scrub ?? time;
  const percent = (value: number) => (duration > 0 ? (value / duration) * 100 : 0);
  const chapters = meta?.chapters ?? [];
  const previews = meta?.previews ?? null;
  const preview = hover && previews ? previewAt(previews, hover.time) : null;
  const previewUrl = useSheet(path, preview?.sheet ?? null);
  const hoverChapter = hover ? chapterAt(chapters, hover.time) : null;

  return (
    <div
      ref={track}
      className={styles.seek}
      role="slider"
      tabIndex={-1}
      aria-label="Position"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(shown)}
      aria-valuetext={clock(shown)}
      data-active={scrub !== null || undefined}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => {
        if (duration <= 0) return;
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        const at = timeAtPointer(event.clientX);
        setScrub(at.time);
        onScrub(true);
        seekTo(at.time, true);
      }}
      onPointerMove={(event) => {
        if (duration <= 0) return;
        const at = timeAtPointer(event.clientX);
        setHover(at);
        onPeek(previews !== null);
        if (scrub !== null) {
          setScrub(at.time);
          seekTo(at.time, false);
        }
      }}
      onPointerUp={(event) => {
        if (scrub === null) return;
        const at = timeAtPointer(event.clientX);
        seekTo(at.time, true);
        setScrub(null);
        onScrub(false);
      }}
      onPointerCancel={() => {
        setScrub(null);
        onScrub(false);
      }}
      onPointerLeave={() => {
        setHover(null);
        onPeek(false);
      }}
    >
      <div className={styles.rail}>
        <div className={styles.buffered} style={{ width: `${percent(bufferedTo)}%` }} />
        <div className={styles.played} style={{ width: `${percent(shown)}%` }} />
        {chapters.slice(1).map((chapter) => (
          <i
            key={chapter.start}
            className={styles.tick}
            style={{ left: `${percent(chapter.start)}%` }}
          />
        ))}
      </div>
      {/* Outside the rail, whose edges would clip them. */}
      {loop.a !== null && (
        <div
          className={styles.loopRange}
          data-open={loop.b === null || undefined}
          style={
            {
              left: `${percent(loop.a)}%`,
              '--span': `${loop.b === null ? 0 : percent(loop.b - loop.a)}%`,
            } as React.CSSProperties
          }
        >
          <i className={styles.loopStart} />
          {loop.b !== null && <i className={styles.loopEnd} />}
        </div>
      )}
      <div className={styles.knob} style={{ left: `${percent(shown)}%` }} />
      {hover && (
        <div className={styles.hover} style={{ '--x': `${hover.x}px` } as React.CSSProperties}>
          {previews && (
            <div
              className={styles.frame}
              style={{
                aspectRatio: `${previews.width} / ${previews.height}`,
                backgroundImage: previewUrl ? `url(${previewUrl})` : undefined,
                backgroundSize: `${previews.cols * 100}% ${previews.rows * 100}%`,
                backgroundPosition: preview
                  ? `${(preview.x / (previews.cols - 1)) * 100}% ${(preview.y / (previews.rows - 1)) * 100}%`
                  : undefined,
              }}
            />
          )}
          {hoverChapter && <span className={styles.hoverChapter}>{hoverChapter.title}</span>}
          <span className={styles.hoverTime}>{clock(hover.time)}</span>
        </div>
      )}
    </div>
  );
}
