import { useEffect, useRef, type RefObject } from 'react';

import { useLatest } from '@/hooks/useLatest';
import type { XRect } from '@/system/linux/protocol';
import { machine } from '@/system/vm/machine';
import type { SurfaceRect } from '@/system/vm/worker/types';

function surfaceRect({ x, y, w, h }: XRect): SurfaceRect {
  return { x, y, width: w, height: h };
}

/**
 * Shows an X window (or popup) in a canvas inside `host`: the emulator
 * worker draws that part of the screen into it. A frozen surface keeps its
 * last picture, for windows that are hidden in X but still animating here.
 */
export function useSurface(
  id: number,
  rect: XRect,
  host: RefObject<HTMLElement | null>,
  className: string,
  frozen = false,
): void {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rectRef = useLatest(rect);

  // A canvas can hand its drawing to a worker only once, so each mount
  // (including React's development double mount) creates its own.
  useEffect(() => {
    const parent = host.current;
    if (!parent) return;
    const canvas = document.createElement('canvas');
    canvas.className = className;
    const { w, h } = rectRef.current;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    parent.prepend(canvas);
    canvasRef.current = canvas;
    machine
      .attachSurface(id, canvas.transferControlToOffscreen(), surfaceRect(rectRef.current))
      .then(() => {
        // It may have moved while the worker was busy.
        machine.moveSurface(id, surfaceRect(rectRef.current));
      })
      .catch(() => undefined);
    return () => {
      machine.detachSurface(id);
      canvas.remove();
      canvasRef.current = null;
    };
  }, [id, host, className, rectRef]);

  const { x, y, w, h } = rect;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    }
    machine.moveSurface(id, { x, y, width: w, height: h });
  }, [id, x, y, w, h]);

  useEffect(() => {
    machine.freezeSurface(id, frozen);
  }, [id, frozen]);
}
