import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import styles from './Viewer.module.css';
import { clampScale, fitScale, rotatedSize, zoomAround, type Size } from './zoom';

export type Zoom = { mode: 'fit' } | { mode: 'fixed'; scale: number };

interface ImageViewProps {
  src: string;
  alt: string;
  zoom: Zoom;
  rotation: number;
  onZoomChange: (zoom: Zoom) => void;
  /** Reports the scale actually used, and the picture's own size. */
  onMeasure: (scale: number, natural: Size) => void;
}

export function ImageView({ src, alt, zoom, rotation, onZoomChange, onMeasure }: ImageViewProps) {
  const viewRef = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState<Size | null>(null);
  const [view, setView] = useState<Size>({ width: 0, height: 0 });
  const pending = useRef<{ x: number; y: number; from: number } | null>(null);

  useEffect(() => {
    const element = viewRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setView({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const size = natural ? rotatedSize(natural, rotation) : null;
  const scale = size ? (zoom.mode === 'fit' ? fitScale(size, view) : zoom.scale) : 1;

  useEffect(() => {
    if (natural) onMeasure(scale, natural);
  }, [scale, natural, onMeasure]);

  // After a zoom around the pointer, keep that point under it.
  useLayoutEffect(() => {
    const element = viewRef.current;
    const anchor = pending.current;
    if (!element || !anchor) return;
    pending.current = null;
    const next = zoomAround(
      { left: element.scrollLeft, top: element.scrollTop },
      anchor,
      anchor.from,
      scale,
    );
    element.scrollLeft = next.left;
    element.scrollTop = next.top;
  }, [scale]);

  const onWheel = (event: React.WheelEvent) => {
    if (!event.ctrlKey && !event.altKey && !event.metaKey) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    pending.current = { x: event.clientX - rect.left, y: event.clientY - rect.top, from: scale };
    onZoomChange({ mode: 'fixed', scale: clampScale(scale * Math.exp(-event.deltaY / 300)) });
  };

  // Drag to pan when the picture is larger than the window.
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const element = viewRef.current;
    if (!element || event.button !== 0) return;
    if (
      element.scrollWidth <= element.clientWidth &&
      element.scrollHeight <= element.clientHeight
    ) {
      return;
    }
    const start = {
      x: event.clientX,
      y: event.clientY,
      left: element.scrollLeft,
      top: element.scrollTop,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    element.dataset.panning = '';
    const move = (e: PointerEvent) => {
      element.scrollLeft = start.left - (e.clientX - start.x);
      element.scrollTop = start.top - (e.clientY - start.y);
    };
    const up = () => {
      delete element.dataset.panning;
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
    };
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
  };

  const box = size ? { width: size.width * scale, height: size.height * scale } : null;

  return (
    <div
      ref={viewRef}
      className={styles.canvas}
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onDoubleClick={() =>
        onZoomChange(
          zoom.mode === 'fit' && scale < 1 ? { mode: 'fixed', scale: 1 } : { mode: 'fit' },
        )
      }
    >
      <div
        className={styles.stage}
        style={
          box
            ? { width: Math.max(box.width, view.width), height: Math.max(box.height, view.height) }
            : undefined
        }
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          className={styles.image}
          onLoad={(event) =>
            setNatural({
              width: event.currentTarget.naturalWidth,
              height: event.currentTarget.naturalHeight,
            })
          }
          style={
            natural
              ? {
                  width: natural.width * scale,
                  height: natural.height * scale,
                  transform: `rotate(${rotation}deg)`,
                }
              : { visibility: 'hidden' }
          }
        />
      </div>
    </div>
  );
}
