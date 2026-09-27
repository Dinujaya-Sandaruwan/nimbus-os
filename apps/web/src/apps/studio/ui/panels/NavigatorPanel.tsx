/**
 * The Navigator panel: the whole image small, with a box round the part
 * on screen. Drag in it to pan; the slider and buttons zoom.
 */
import { ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';

import { Slider } from '@/components/controls/Slider';

import { zoomStep, zoomTo } from '../../commands/view';
import { renderDocument } from '../../engine/composite';
import { useStudio } from '../../state/store';
import { formatZoom } from '../../state/view';
import type { ToolApi } from '../../tools/types';
import { centreOn, sliderToZoom, visibleRect, ZOOM_SLIDER, zoomToSlider } from './navigator';
import styles from './Navigator.module.css';
import panel from './Panels.module.css';

const BOX = { width: 240, height: 150 };
/** How long edits settle before the thumbnail redraws. */
const REDRAW_DELAY = 200;

function fitBox(width: number, height: number) {
  const scale = Math.min(BOX.width / width, BOX.height / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    scale,
  };
}

/** Draws the composite into the thumbnail canvas once edits pause. */
function useThumbnail(width: number, height: number) {
  const ref = useRef<HTMLCanvasElement>(null);
  const doc = useStudio((s) => s.preview.doc ?? s.doc);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const canvas = ref.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      const pixels = renderDocument(doc);
      const full = document.createElement('canvas');
      full.width = pixels.width;
      full.height = pixels.height;
      full.getContext('2d')?.putImageData(new ImageData(pixels.data, pixels.width), 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(full, 0, 0, canvas.width, canvas.height);
    }, REDRAW_DELAY);
    return () => window.clearTimeout(timer);
  }, [doc, width, height]);
  return ref;
}

function ZoomField({ zoom, onZoom }: { zoom: number; onZoom: (zoom: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const percent = Number(draft?.replace('%', ''));
    if (draft !== null && Number.isFinite(percent) && percent > 0) onZoom(percent / 100);
    setDraft(null);
  };
  return (
    <input
      className={styles.zoomField}
      aria-label="Zoom level"
      value={draft ?? formatZoom(zoom)}
      onChange={(event) => setDraft(event.target.value)}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit();
      }}
    />
  );
}

export function NavigatorPanel({ api }: { api: ToolApi }) {
  const width = useStudio((s) => s.doc.width);
  const height = useStudio((s) => s.doc.height);
  const view = useStudio((s) => s.view);
  const box = fitBox(width, height);
  const canvas = useThumbnail(box.width, box.height);
  const shown = visibleRect(view, api.viewport(), { width, height });
  const whole = shown.width >= width && shown.height >= height;

  const panTo = (event: PointerEvent<HTMLDivElement>) => {
    const frame = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - frame.left) / box.scale;
    const y = (event.clientY - frame.top) / box.scale;
    const state = api.store.getState();
    state.setView(centreOn(state.view, api.viewport(), x, y));
  };

  return (
    <div className={styles.navigator}>
      <div className={styles.navigatorStage}>
        <div
          className={styles.navigatorFrame}
          style={{ width: box.width, height: box.height }}
          aria-label="Navigator"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            panTo(event);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) panTo(event);
          }}
        >
          <canvas ref={canvas} width={box.width} height={box.height} />
          {!whole && (
            <div
              className={styles.navigatorView}
              data-testid="navigator-view"
              style={{
                left: shown.x * box.scale,
                top: shown.y * box.scale,
                width: shown.width * box.scale,
                height: shown.height * box.scale,
              }}
            />
          )}
        </div>
      </div>
      <div className={styles.navigatorZoom}>
        <ZoomField zoom={view.zoom} onZoom={(zoom) => zoomTo(api, zoom)} />
        <button
          type="button"
          className={panel.iconButton}
          aria-label="Zoom out"
          onClick={() => zoomStep(api, -1)}
        >
          <ZoomOut size={13} />
        </button>
        <div className={styles.navigatorSlider}>
          <Slider
            label="Zoom"
            variant="thin"
            value={zoomToSlider(view.zoom)}
            min={ZOOM_SLIDER.min}
            max={ZOOM_SLIDER.max}
            step={0.05}
            onChange={(value) => zoomTo(api, sliderToZoom(value))}
          />
        </div>
        <button
          type="button"
          className={panel.iconButton}
          aria-label="Zoom in"
          onClick={() => zoomStep(api, 1)}
        >
          <ZoomIn size={13} />
        </button>
      </div>
    </div>
  );
}
