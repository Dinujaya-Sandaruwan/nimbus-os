/**
 * Small pictures of a layer and its mask for the Layers panel, sampled
 * straight from the pixels so they cost little to redraw.
 */
import { Folder, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';

import { toCss } from '../../engine/color';
import type { Layer, LayerMask } from '../../engine/document';
import styles from './Panels.module.css';

/** The longest side of a thumbnail. */
const BOX = 32;

const fit = (width: number, height: number) => {
  const scale = BOX / Math.max(width, height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

/** Draws `sample(docX, docY, out)` into a canvas the size of the document's thumbnail. */
function useSampled(
  docWidth: number,
  docHeight: number,
  sample: ((x: number, y: number, out: Uint8ClampedArray, at: number) => void) | null,
) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { width, height } = fit(docWidth, docHeight);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !sample) return;
    const image = ctx.createImageData(width, height);
    for (let ty = 0; ty < height; ty++) {
      const y = Math.floor(((ty + 0.5) * docHeight) / height);
      for (let tx = 0; tx < width; tx++) {
        const x = Math.floor(((tx + 0.5) * docWidth) / width);
        sample(x, y, image.data, (ty * width + tx) * 4);
      }
    }
    ctx.putImageData(image, 0, 0);
  }, [width, height, docWidth, docHeight, sample]);
  return { ref, width, height };
}

interface Props {
  layer: Layer;
  docWidth: number;
  docHeight: number;
}

export function LayerThumbnail({ layer, docWidth, docHeight }: Props) {
  const raster = 'pixels' in layer ? layer : null;
  const pixels = raster?.pixels ?? null;
  const left = raster?.x ?? 0;
  const top = raster?.y ?? 0;
  const sample = useMemo(
    () => (pixels ? sampler(pixels.data, pixels.width, pixels.height, left, top) : null),
    [pixels, left, top],
  );
  const { ref, width, height } = useSampled(docWidth, docHeight, sample);

  if (layer.kind === 'group') {
    return (
      <span className={styles.thumbIcon} aria-hidden>
        <Folder size={16} />
      </span>
    );
  }
  if (layer.kind === 'adjustment') {
    return (
      <span className={styles.thumbIcon} aria-hidden>
        <SlidersHorizontal size={16} />
      </span>
    );
  }
  if (layer.kind === 'fill') {
    const { fill } = layer;
    const background =
      fill.type === 'color'
        ? toCss(fill.color)
        : `linear-gradient(90deg, ${fill.stops.map((s) => `${toCss(s.color)} ${s.offset * 100}%`).join(', ')})`;
    return <span className={styles.thumb} style={{ width, height, background }} aria-hidden />;
  }
  return <canvas ref={ref} className={styles.thumb} width={width} height={height} aria-hidden />;
}

/** Copies the document-space pixel from a layer's own pixels, or clears it. */
function sampler(
  data: Uint8ClampedArray,
  pw: number,
  ph: number,
  left: number,
  top: number,
): (x: number, y: number, out: Uint8ClampedArray, at: number) => void {
  return (x, y, out, at) => {
    const lx = x - left;
    const ly = y - top;
    if (lx < 0 || ly < 0 || lx >= pw || ly >= ph) return;
    const i = (ly * pw + lx) * 4;
    out[at] = data[i] ?? 0;
    out[at + 1] = data[i + 1] ?? 0;
    out[at + 2] = data[i + 2] ?? 0;
    out[at + 3] = data[i + 3] ?? 0;
  };
}

export function MaskThumbnail({
  mask,
  docWidth,
  docHeight,
}: {
  mask: LayerMask;
  docWidth: number;
  docHeight: number;
}) {
  const { data, width: mw, height: mh } = mask.mask;
  const { x: left, y: top, outside } = mask;
  const sample = useMemo(
    () => (x: number, y: number, out: Uint8ClampedArray, at: number) => {
      const lx = x - left;
      const ly = y - top;
      const inside = lx >= 0 && ly >= 0 && lx < mw && ly < mh;
      const v = inside ? (data[ly * mw + lx] ?? 0) : outside;
      out[at] = v;
      out[at + 1] = v;
      out[at + 2] = v;
      out[at + 3] = 255;
    },
    [data, mw, mh, left, top, outside],
  );
  const { ref, width, height } = useSampled(docWidth, docHeight, sample);
  return (
    <canvas
      ref={ref}
      className={styles.thumb}
      width={width}
      height={height}
      data-disabled={!mask.enabled || undefined}
      aria-hidden
    />
  );
}
