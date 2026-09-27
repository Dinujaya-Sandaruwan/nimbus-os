/**
 * The Curves graph: click to add a point, drag to move it, drag it off the
 * graph (or double-click it) to remove it. The ends can move but not go.
 */
import { useRef, useState, type MouseEvent, type PointerEvent } from 'react';

import { curveValues, normalizeCurve, type CurvePoint } from '../../engine/curves';
import styles from './graphs.module.css';
import { GRAPH_COLORS, histogramPath, type GraphColor } from './graph-paths';

interface Props {
  points: CurvePoint[];
  counts: Uint32Array | null;
  color: GraphColor;
  onChange: (points: CurvePoint[]) => void;
}

const SIZE = 256;
/** How close, in curve units, a click must be to grab a point. */
const GRAB = 10;

function curvePath(points: CurvePoint[]): string {
  const values = curveValues(points);
  let path = '';
  for (let x = 0; x < 256; x += 1) {
    path += `${x === 0 ? 'M' : ' L'}${x} ${(255 - (values[x] ?? x)).toFixed(1)}`;
  }
  return path;
}

export function CurvesEditor({ points, counts, color, onChange }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [readout, setReadout] = useState<CurvePoint | null>(null);

  const toCurve = (event: PointerEvent): CurvePoint => {
    const box = svg.current?.getBoundingClientRect();
    if (!box || box.width === 0) return { x: 0, y: 0 };
    return {
      x: Math.round(((event.clientX - box.left) / box.width) * 255),
      y: Math.round(255 - ((event.clientY - box.top) / box.height) * 255),
    };
  };

  const nearest = (p: CurvePoint): number =>
    points.findIndex((q) => Math.abs(q.x - p.x) <= GRAB && Math.abs(q.y - p.y) <= GRAB);

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = toCurve(event);
    let index = nearest(p);
    if (index < 0) {
      // A new point sits on the curve under the click, so the click alone
      // doesn't change anything.
      const y = Math.round(curveValues(points)[Math.min(255, Math.max(0, p.x))] ?? p.x);
      const next = normalizeCurve([...points, { x: p.x, y }]);
      index = next.findIndex((q) => q.x === Math.min(255, Math.max(0, p.x)));
      onChange(next);
    }
    setDragging(index);
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const p = toCurve(event);
    setReadout({ x: Math.min(255, Math.max(0, p.x)), y: Math.min(255, Math.max(0, p.y)) });
    if (dragging === null) return;
    const isEnd = dragging === 0 || dragging === points.length - 1;
    const outside = p.y < -24 || p.y > 279 || p.x < -24 || p.x > 279;
    if (outside && !isEnd) {
      onChange(points.filter((_, i) => i !== dragging));
      setDragging(null);
      return;
    }
    // A point stays between its neighbours so the order never flips.
    const low = (points[dragging - 1]?.x ?? -1) + 1;
    const high = (points[dragging + 1]?.x ?? 256) - 1;
    const x = Math.min(high, Math.max(low, p.x));
    const y = Math.min(255, Math.max(0, p.y));
    onChange(points.map((q, i) => (i === dragging ? { x, y } : q)));
  };

  const onDoubleClick = (event: MouseEvent<SVGSVGElement>) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return;
    const p = {
      x: Math.round(((event.clientX - box.left) / box.width) * 255),
      y: Math.round(255 - ((event.clientY - box.top) / box.height) * 255),
    };
    const index = nearest(p);
    if (index > 0 && index < points.length - 1) onChange(points.filter((_, i) => i !== index));
  };

  const stroke = color ? GRAPH_COLORS[color] : 'currentColor';
  return (
    <div className={styles.curves}>
      <svg
        ref={svg}
        className={styles.curveGraph}
        viewBox={`0 0 ${SIZE - 1} ${SIZE - 1}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => setDragging(null)}
        onPointerLeave={() => setReadout(null)}
        onDoubleClick={onDoubleClick}
        role="img"
        aria-label="Curve"
      >
        {counts && <path d={histogramPath(counts, 255, 255)} className={styles.backdrop} />}
        {[64, 128, 191].map((v) => (
          <g key={v} className={styles.grid}>
            <line x1={v} x2={v} y1={0} y2={255} />
            <line x1={0} x2={255} y1={v} y2={v} />
          </g>
        ))}
        <line x1={0} y1={255} x2={255} y2={0} className={styles.diagonal} />
        <path d={curvePath(points)} fill="none" stroke={stroke} strokeWidth={2} />
        {points.map((p, i) => (
          <rect
            key={i}
            x={p.x - 4}
            y={255 - p.y - 4}
            width={8}
            height={8}
            className={styles.point}
            data-active={i === dragging || undefined}
          />
        ))}
      </svg>
      <div className={styles.readout}>
        <span>Input: {readout?.x ?? '—'}</span>
        <span>Output: {readout?.y ?? '—'}</span>
      </div>
    </div>
  );
}
