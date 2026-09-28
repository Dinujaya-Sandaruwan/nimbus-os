/**
 * A Lumetri curve to draw on: click to add a point and drag it, drag
 * points to bend the curve, and double-click or Ctrl-click a point to take
 * it away. A focused point moves with the arrow keys and goes with Delete.
 */
import { useRef, useState } from 'react';

import {
  hueCurve,
  levelCurve,
  NEUTRAL,
  pairs,
  toneCurve,
  type CurvePoints,
} from '../../shared/effects/video/curves';
import styles from './LumetriColor.module.css';
import { addPoint, canRemove, movePoint, removePoint, type CurveMode } from './curve-points';

interface Props {
  label: string;
  points: CurvePoints;
  mode: CurveMode;
  /** The line's colour, e.g. red for the red curve. */
  stroke: string;
  width: number;
  height: number;
  /** Called as a drag starts; its result takes each set of points of the drag. */
  onDrag: () => (points: number[]) => void;
  onSet: (points: number[]) => void;
}

const SAMPLES = 96;
const NUDGE = 0.01;

const curveOf = (mode: CurveMode, points: CurvePoints) =>
  mode === 'tone' ? toneCurve(points) : mode === 'hue' ? hueCurve(points) : levelCurve(points);

export function CurveEditor(props: Props) {
  const { label, points, mode, stroke, width, height, onDrag, onSet } = props;
  /** The point being dragged; its History step starts once it moves. */
  const drag = useRef<{
    index: number;
    points: number[];
    set: ((p: number[]) => void) | null;
  } | null>(null);
  /** The point last pressed; captured pointers send double-clicks to the svg, not it. */
  const pressed = useRef(-1);
  const [focused, setFocused] = useState(-1);
  const at = pairs(points);
  const curve = curveOf(mode, points);
  const px = (x: number) => x * width;
  const py = (y: number) => (1 - y) * height;
  const path = Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const x = i / SAMPLES;
    return `${i ? 'L' : 'M'}${px(x).toFixed(1)},${py(curve(x)).toFixed(1)}`;
  }).join('');

  const where = (event: React.PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - box.left) / box.width,
      y: 1 - (event.clientY - box.top) / box.height,
    };
  };

  const remove = (index: number) => {
    if (!canRemove(points, index, mode)) return;
    onSet(removePoint(points, index));
    setFocused(-1);
  };

  return (
    <div className={styles.curveBox}>
      <svg
        className={`${styles.curve} ${styles[mode]}`}
        width={width}
        height={height}
        viewBox={`0 0 ${String(width)} ${String(height)}`}
        role="group"
        aria-label={label}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const target = event.target as Element;
          const hit = target.getAttribute('data-point');
          pressed.current = hit === null ? -1 : Number(hit);
          event.currentTarget.setPointerCapture(event.pointerId);
          if (hit !== null) {
            const index = Number(hit);
            if (event.ctrlKey || event.metaKey) remove(index);
            else drag.current = { index, points: [...points], set: null };
            setFocused(index);
            return;
          }
          const { x, y } = where(event);
          const added = addPoint(points, x, y, mode);
          if (added.index < 0) return;
          drag.current = { index: added.index, points: added.points, set: onDrag() };
          drag.current.set?.(added.points);
          setFocused(added.index);
        }}
        onPointerMove={(event) => {
          const current = drag.current;
          if (!current) return;
          const { x, y } = where(event);
          current.points = movePoint(current.points, current.index, x, y);
          current.set ??= onDrag();
          current.set(current.points);
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onDoubleClick={() => {
          if (pressed.current >= 0) remove(pressed.current);
        }}
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <g key={f} className={styles.curveGrid}>
            <line x1={px(f)} x2={px(f)} y1={0} y2={height} />
            <line x1={0} x2={width} y1={py(f)} y2={py(f)} />
          </g>
        ))}
        {mode === 'tone' ? (
          <line className={styles.curveGuide} x1={0} y1={height} x2={width} y2={0} />
        ) : (
          <line className={styles.curveGuide} x1={0} y1={py(NEUTRAL)} x2={width} y2={py(NEUTRAL)} />
        )}
        <path className={styles.curveLine} d={path} style={{ stroke }} />
        {at.map(([x, y], i) => (
          <circle
            key={i}
            data-point={i}
            className={styles.curvePoint}
            cx={px(x)}
            cy={py(y)}
            r={4}
            tabIndex={0}
            role="slider"
            aria-label={`${label} point ${String(i + 1)}`}
            aria-valuetext={`${String(Math.round(x * 100))}%, ${String(Math.round(y * 100))}%`}
            aria-selected={focused === i}
            style={{ stroke }}
            onFocus={() => {
              setFocused(i);
            }}
            onKeyDown={(event) => {
              const moves: Record<string, [number, number]> = {
                ArrowLeft: [-NUDGE, 0],
                ArrowRight: [NUDGE, 0],
                ArrowUp: [0, NUDGE],
                ArrowDown: [0, -NUDGE],
              };
              const move = moves[event.key];
              if (move) {
                event.preventDefault();
                event.stopPropagation();
                onSet(movePoint(points, i, x + move[0], y + move[1]));
              } else if (event.key === 'Delete' || event.key === 'Backspace') {
                event.preventDefault();
                event.stopPropagation();
                remove(i);
              }
            }}
          />
        ))}
      </svg>
    </div>
  );
}
