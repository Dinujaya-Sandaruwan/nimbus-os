/**
 * Pixel rulers along the top and left of the canvas, following the view
 * and marking where the pointer is. Dragging out of a ruler makes a guide.
 * Drawn on canvases, outside React, so they keep up with panning.
 */
import { useEffect, useRef, type ReactNode } from 'react';

import { useStudio, useStudioStore, type StudioStore } from '../state/store';
import { toImage, type View } from '../state/view';
import { dragGuide, type GuideDrag } from '../tools/guides';
import styles from './Rulers.module.css';

/** The smallest gap between numbered ticks, in screen pixels. */
const MIN_GAP = 56;

/** The number of document pixels between numbered ticks at a zoom. */
function majorStep(zoom: number, minGap = MIN_GAP): number {
  for (let scale = 1; ; scale *= 10) {
    for (const m of [1, 2, 5]) {
      if (m * scale * zoom >= minGap) return m * scale;
    }
  }
}

const SIZE = 20;

function drawRuler(canvas: HTMLCanvasElement, store: StudioStore, vertical: boolean): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const scale = globalThis.devicePixelRatio || 1;
  const length = vertical ? canvas.clientHeight : canvas.clientWidth;
  const w = Math.round((vertical ? SIZE : length) * scale);
  const h = Math.round((vertical ? length : SIZE) * scale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  } else {
    ctx.clearRect(0, 0, w, h);
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const { view, pointer } = store.getState();
  const offset = vertical ? view.y : view.x;
  const color = getComputedStyle(canvas).color;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1;
  ctx.font = '9px -apple-system, system-ui, sans-serif';
  ctx.textBaseline = 'top';
  const major = majorStep(view.zoom);
  const minor = major >= 5 ? major / 5 : major;
  const first = Math.floor(-offset / view.zoom / minor) * minor;
  const line = (at: number, from: number): void => {
    if (vertical) {
      ctx.moveTo(from, at);
      ctx.lineTo(SIZE, at);
    } else {
      ctx.moveTo(at, from);
      ctx.lineTo(at, SIZE);
    }
  };
  ctx.beginPath();
  for (let value = first; value * view.zoom + offset <= length; value += minor) {
    const at = Math.round(value * view.zoom + offset) + 0.5;
    const isMajor = Math.abs(value / major - Math.round(value / major)) < 1e-6;
    line(at, isMajor ? 0 : SIZE - 5);
    if (!isMajor) continue;
    const label = String(Math.round(value));
    if (vertical) {
      // Numbers on the left ruler read upward, just below their tick.
      ctx.save();
      ctx.translate(2, at + 3 + ctx.measureText(label).width);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(label, 0, 0);
      ctx.restore();
    } else {
      ctx.fillText(label, at + 3, 2);
    }
  }
  ctx.stroke();
  if (pointer) {
    const at = Math.round((vertical ? pointer.y : pointer.x) * view.zoom + offset) + 0.5;
    ctx.beginPath();
    ctx.strokeStyle = 'rgb(20, 115, 230)';
    line(at, 0);
    ctx.stroke();
  }
}

function Ruler({ vertical }: { vertical: boolean }) {
  const store = useStudioStore();
  const ref = useRef<HTMLCanvasElement>(null);
  const drag = useRef<GuideDrag | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        drawRuler(canvas, store, vertical);
      });
    };
    const unsubscribe = store.subscribe((state, previous) => {
      if (state.view !== previous.view || state.pointer !== previous.pointer) schedule();
    });
    const observer = new ResizeObserver(schedule);
    observer.observe(canvas);
    return () => {
      unsubscribe();
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [store, vertical]);

  /** Pointer to document, measured from the canvas beside this ruler. */
  const pointOf = (event: React.PointerEvent, view: View) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return toImage(view, {
      x: event.clientX - (vertical ? rect.right : rect.left),
      y: event.clientY - (vertical ? rect.top : rect.bottom),
    });
  };

  return (
    <canvas
      ref={ref}
      className={vertical ? styles.left : styles.top}
      title="Drag onto the canvas to make a guide"
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        store.getState().set({ showGuides: true });
        drag.current = dragGuide(store, vertical ? 'vertical' : 'horizontal', null);
      }}
      onPointerMove={(event) => drag.current?.move(pointOf(event, store.getState().view))}
      onPointerUp={(event) => {
        drag.current?.up(pointOf(event, store.getState().view));
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current?.cancel();
        drag.current = null;
      }}
    />
  );
}

export function RulerFrame({ children }: { children: ReactNode }) {
  const on = useStudio((s) => s.showRulers);
  return (
    <div className={styles.frame} data-rulers={on || undefined}>
      <div className={styles.corner} />
      <Ruler vertical={false} />
      <Ruler vertical />
      {children}
    </div>
  );
}
