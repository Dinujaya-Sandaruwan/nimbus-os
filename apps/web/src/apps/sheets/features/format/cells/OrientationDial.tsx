import type { PointerEvent } from 'react';

import styles from './FormatCells.module.css';
import { CX, CY, dialAngle, dialPoint, R, VERTICAL_TEXT } from './orientation';

/**
 * The Alignment tab's Orientation: a box of letters set one under another,
 * and the half dial whose marker turns the text, by click or drag.
 */
export function OrientationDial({
  rotation,
  onRotate,
}: {
  /** Degrees -90 to 90, VERTICAL_TEXT, or undefined for a mixed selection. */
  rotation: number | undefined;
  onRotate: (rotation: number) => void;
}) {
  const vertical = rotation === VERTICAL_TEXT;
  const angle = rotation === undefined || vertical ? 0 : rotation;
  const marker = dialPoint(angle, R);
  const end = dialPoint(angle, 30);

  const point = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    // The drawing keeps its shape, centred in the box, as SVG's default `meet` places it.
    const scale = box.width && box.height ? Math.max(120 / box.width, 132 / box.height) : 1;
    const left = box.left + (box.width - 120 / scale) / 2;
    const top = box.top + (box.height - 132 / scale) / 2;
    onRotate(dialAngle((event.clientX - left) * scale, (event.clientY - top) * scale));
  };

  return (
    <div className={styles.orientation}>
      <button
        type="button"
        className={styles.vertical}
        aria-label="Vertical text"
        aria-pressed={vertical}
        onClick={() => onRotate(vertical ? 0 : VERTICAL_TEXT)}
      >
        {'Text'.split('').map((letter, index) => (
          <span key={index}>{letter}</span>
        ))}
      </button>
      <svg
        className={styles.dial}
        viewBox="0 0 120 132"
        role="slider"
        aria-label="Orientation"
        aria-valuemin={-90}
        aria-valuemax={90}
        aria-valuenow={angle}
        tabIndex={0}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          point(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) point(event);
        }}
        onKeyDown={(event) => {
          const step = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
          if (!step) return;
          event.preventDefault();
          onRotate(Math.max(-90, Math.min(90, angle + step * 15)));
        }}
      >
        {Array.from({ length: 13 }, (_, index) => {
          const degrees = -90 + index * 15;
          const dot = dialPoint(degrees, R);
          const major = degrees % 45 === 0;
          return (
            <rect
              key={degrees}
              x={dot.x - (major ? 2.5 : 1.5)}
              y={dot.y - (major ? 2.5 : 1.5)}
              width={major ? 5 : 3}
              height={major ? 5 : 3}
              transform={`rotate(45 ${dot.x} ${dot.y})`}
              fill="currentColor"
              opacity={0.55}
            />
          );
        })}
        <text
          x={CX + 2}
          y={CY}
          dominantBaseline="central"
          fontSize={13}
          fill="currentColor"
          opacity={vertical ? 0.35 : 1}
          transform={`rotate(${-angle} ${CX} ${CY})`}
        >
          Text
        </text>
        {!vertical && rotation !== undefined && (
          <>
            <line x1={end.x} y1={end.y} x2={marker.x} y2={marker.y} stroke="currentColor" />
            <rect
              x={marker.x - 3.5}
              y={marker.y - 3.5}
              width={7}
              height={7}
              transform={`rotate(45 ${marker.x} ${marker.y})`}
              fill="#e81123"
            />
          </>
        )}
      </svg>
    </div>
  );
}
