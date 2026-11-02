/**
 * The time ruler over the tracks: timecode ticks, the in/out range,
 * sequence markers and the playhead's head. Dragging on it scrubs.
 */
import { useEffect, useRef } from 'react';

import { setPlayhead } from '../../shared/commands/sequence';
import { markerColor } from '../../shared/model/labels';
import type { Sequence } from '../../shared/model/types';
import { useMontageStore } from '../../shared/store/store';
import { formatTimecode } from '../../shared/time';
import { useDocumentTheme } from '../../shared/ui/useDocumentTheme';
import { frameUnderX, rulerSteps, xOfFrame, type Viewport } from './geometry';
import styles from './Timeline.module.css';

interface Props {
  sequence: Sequence;
  view: Viewport;
  playhead: number;
  width: number;
}

function drawTicks(canvas: HTMLCanvasElement, sequence: Sequence, view: Viewport, width: number) {
  const scale = window.devicePixelRatio || 1;
  const height = canvas.clientHeight;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (!context) return;
  context.scale(scale, scale);
  context.clearRect(0, 0, width, height);
  const color = getComputedStyle(canvas).color;
  context.strokeStyle = color;
  context.fillStyle = color;
  context.font = '10px ui-monospace, Menlo, monospace';
  context.lineWidth = 1;
  const { major, minor } = rulerSteps(view.zoom, sequence.rate);
  const first = Math.floor(frameUnderX(0, view) / minor) * minor;
  const last = frameUnderX(width, view) + minor;
  context.beginPath();
  for (let frame = first; frame <= last; frame += minor) {
    const x = Math.round(xOfFrame(frame, view)) + 0.5;
    const tall = frame % major === 0;
    context.moveTo(x, height - 8);
    context.lineTo(x, height - (tall ? 22 : 13));
    if (tall) context.fillText(formatTimecode(frame, sequence.rate), x + 3, height - 14);
  }
  context.stroke();
}

export function Ruler({ sequence, view, playhead, width }: Props) {
  const store = useMontageStore();
  const canvas = useRef<HTMLCanvasElement>(null);
  const theme = useDocumentTheme();

  useEffect(() => {
    if (canvas.current && width > 0) drawTicks(canvas.current, sequence, view, width);
  }, [sequence, view, width, theme]);

  const scrub = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setPlayhead(store, frameUnderX(event.clientX - box.left, view));
  };

  const { inPoint, outPoint } = sequence;
  const hasRange = inPoint !== null || outPoint !== null;
  const rangeFrom = xOfFrame(inPoint ?? 0, view);
  const rangeTo = outPoint === null ? width : xOfFrame(outPoint, view);

  return (
    <div
      className={styles.ruler}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        scrub(event);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) scrub(event);
      }}
    >
      <canvas ref={canvas} className={styles.rulerCanvas} />
      {hasRange && (
        <div
          className={styles.range}
          style={{ left: Math.max(0, rangeFrom), width: Math.max(0, rangeTo - rangeFrom) }}
        />
      )}
      {sequence.markers.map((marker) => {
        const x = xOfFrame(marker.time, view);
        if (x < -20 || x > width + 20) return null;
        const long = marker.duration > 0;
        return (
          <div
            key={marker.id}
            className={styles.marker}
            data-long={long || undefined}
            title={marker.name || marker.comment || 'Marker'}
            style={{
              left: x,
              width: long ? Math.max(10, marker.duration * view.zoom) : undefined,
              background: markerColor(marker.color),
            }}
          />
        );
      })}
      <div className={styles.head} style={{ left: xOfFrame(playhead, view) }} />
    </div>
  );
}
