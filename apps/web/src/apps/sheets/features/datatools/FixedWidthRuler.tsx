import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

import styles from './DataTools.module.css';

/** The preview's left padding, where position 0 starts. */
const PAD = 6;
/** A character's width when the page can't measure one, as in tests. */
const FALLBACK_CHAR = 7;

/** The ruler's tick labels: a number at every tenth character. */
function ticks(width: number): string {
  let text = '';
  for (let at = 0; at < width; at += 10) text += String(at).padEnd(10);
  return text;
}

/**
 * Fixed width's Data preview: the lines under a ruler, with an arrowed
 * line at each break. A click on the ruler or the text adds a break
 * there, dragging one moves it, and a double click removes it. A focused
 * break moves with the arrow keys and goes with Delete.
 */
export function FixedWidthRuler({
  lines,
  breaks,
  onChange,
}: {
  lines: readonly string[];
  breaks: readonly number[];
  onChange: (breaks: number[]) => void;
}) {
  const ruler = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const [charWidth, setCharWidth] = useState(FALLBACK_CHAR);
  const [dragging, setDragging] = useState<number>();
  const width = Math.max(1, ...lines.map((line) => line.length));

  useLayoutEffect(() => {
    const measured = (measure.current?.getBoundingClientRect().width ?? 0) / 10;
    if (measured > 0) setCharWidth(measured);
  }, []);

  const valid = (at: number) => at > 0 && at < width;
  const set = (next: number[]) => onChange([...new Set(next.filter(valid))].sort((a, b) => a - b));
  const positionAt = (clientX: number) => {
    const left = ruler.current?.getBoundingClientRect().left ?? 0;
    return Math.round((clientX - left - PAD) / charWidth);
  };

  const add = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const at = positionAt(event.clientX);
    if (valid(at) && !breaks.includes(at)) set([...breaks, at]);
  };
  const grab = (index: number) => (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(index);
  };
  const drag = (index: number) => (event: PointerEvent) => {
    if (dragging !== index) return;
    // A break stays between its neighbours, so dragging never reorders them.
    const low = (breaks[index - 1] ?? 0) + 1;
    const high = (breaks[index + 1] ?? width) - 1;
    const at = Math.min(high, Math.max(low, positionAt(event.clientX)));
    if (at !== breaks[index]) set(breaks.map((pos, i) => (i === index ? at : pos)));
  };
  const drop = () => setDragging(undefined);
  const remove = (index: number) => set(breaks.filter((_, i) => i !== index));
  const keys = (index: number) => (event: KeyboardEvent) => {
    const at = breaks[index] ?? 0;
    if (event.key === 'Delete' || event.key === 'Backspace') remove(index);
    else if (event.key === 'ArrowLeft' && valid(at - 1) && !breaks.includes(at - 1))
      set(breaks.map((pos, i) => (i === index ? at - 1 : pos)));
    else if (event.key === 'ArrowRight' && valid(at + 1) && !breaks.includes(at + 1))
      set(breaks.map((pos, i) => (i === index ? at + 1 : pos)));
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div className={styles.preview} role="region" aria-label="Data preview">
      <div
        ref={ruler}
        className={styles.ruler}
        data-testid="ruler"
        role="presentation"
        onPointerDown={add}
      >
        <span ref={measure} className={styles.measure} aria-hidden>
          0000000000
        </span>
        <div className={styles.ticks} style={{ width: width * charWidth }} aria-hidden>
          {ticks(width)}
        </div>
        <pre className={styles.lines}>{lines.join('\n')}</pre>
        {breaks.map((at, index) => (
          <button
            key={index}
            type="button"
            className={styles.break}
            style={{ left: PAD + at * charWidth }}
            aria-label={`Break line at ${at}`}
            data-dragging={dragging === index || undefined}
            onPointerDown={grab(index)}
            onPointerMove={drag(index)}
            onPointerUp={drop}
            onPointerCancel={drop}
            onDoubleClick={() => remove(index)}
            onKeyDown={keys(index)}
          />
        ))}
      </div>
    </div>
  );
}
