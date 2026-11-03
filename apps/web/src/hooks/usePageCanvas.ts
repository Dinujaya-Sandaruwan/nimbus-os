import { useEffect, useRef } from 'react';

import type { PDFPageProxy } from '@/lib/pdf';

/** Renders one page into a canvas at the given scale, sharp on HiDPI screens. */
export function usePageCanvas(page: PDFPageProxy | null, scale: number, visible: boolean) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!page || !canvas || !visible) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const viewport = page.getViewport({ scale: scale * ratio });
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const task = page.render({ canvas, viewport });
    task.promise.catch(() => undefined);
    return () => task.cancel();
  }, [page, scale, visible]);
  return canvasRef;
}
