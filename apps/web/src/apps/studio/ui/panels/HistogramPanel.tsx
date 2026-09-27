/**
 * The Histogram panel: how the image's (or the active layer's) pixels
 * spread over the 256 levels, per channel, with the statistics and the
 * count at the level under the pointer.
 */
import { useEffect, useState } from 'react';

import { renderDocument, renderLayer } from '../../engine/composite';
import { findLayer } from '../../engine/document';
import { histogram, histogramStats, type Histogram } from '../../engine/histogram';
import { useStudio } from '../../state/store';
import { GRAPH_COLORS, histogramPath } from '../dialogs/graph-paths';
import styles from './Histogram.module.css';

type Channel = 'colors' | 'luminosity' | 'r' | 'g' | 'b';
type Source = 'image' | 'layer';

const CHANNELS: { value: Channel; label: string }[] = [
  { value: 'colors', label: 'Colors' },
  { value: 'luminosity', label: 'Luminosity' },
  { value: 'r', label: 'Red' },
  { value: 'g', label: 'Green' },
  { value: 'b', label: 'Blue' },
];

const W = 256;
const H = 100;
/** Past this many pixels the histogram samples, like Photoshop's cache. */
const SAMPLE_LIMIT = 1_000_000;
const DELAY = 200;

function useHistogram(source: Source): Histogram | null {
  const doc = useStudio((s) => s.preview.doc ?? s.doc);
  const [result, setResult] = useState<Histogram | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const layer = source === 'layer' ? findLayer(doc.layers, doc.activeId ?? '') : null;
      const pixels = layer ? renderLayer(doc, layer) : renderDocument(doc);
      const step = Math.max(1, Math.ceil((pixels.width * pixels.height) / SAMPLE_LIMIT));
      setResult(histogram(pixels, step));
    }, DELAY);
    return () => window.clearTimeout(timer);
  }, [doc, source]);
  return result;
}

/** The counts one channel shows; Colors reads as luminosity for statistics. */
const countsFor = (h: Histogram, channel: Channel): Uint32Array =>
  channel === 'colors' ? h.luminosity : h[channel];

export function HistogramPanel() {
  const [channel, setChannel] = useState<Channel>('colors');
  const [source, setSource] = useState<Source>('image');
  const [level, setLevel] = useState<number | null>(null);
  const data = useHistogram(source);
  const counts = data ? countsFor(data, channel) : null;
  const stats = counts ? histogramStats(counts) : null;

  let below = 0;
  if (counts && level !== null) for (let i = 0; i <= level; i++) below += counts[i] ?? 0;

  return (
    <div className={styles.histogram}>
      <div className={styles.histogramControls}>
        <select
          aria-label="Channel"
          value={channel}
          onChange={(event) => setChannel(event.target.value as Channel)}
        >
          {CHANNELS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Source"
          value={source}
          onChange={(event) => setSource(event.target.value as Source)}
        >
          <option value="image">Entire Image</option>
          <option value="layer">Selected Layer</option>
        </select>
      </div>
      <svg
        className={styles.histogramGraph}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${CHANNELS.find((c) => c.value === channel)?.label ?? ''} histogram`}
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          if (box.width > 0) {
            setLevel(
              Math.min(
                255,
                Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * 256)),
              ),
            );
          }
        }}
        onPointerLeave={() => setLevel(null)}
      >
        {data &&
          (channel === 'colors' ? (
            (['r', 'g', 'b'] as const).map((c) => (
              <path
                key={c}
                d={histogramPath(data[c], W, H)}
                fill={GRAPH_COLORS[c]}
                opacity={0.55}
                style={{ mixBlendMode: 'screen' }}
              />
            ))
          ) : (
            <path
              d={histogramPath(data[channel], W, H)}
              fill={channel === 'luminosity' ? 'currentColor' : GRAPH_COLORS[channel]}
              opacity={0.8}
            />
          ))}
        {level !== null && (
          <line
            x1={level + 0.5}
            x2={level + 0.5}
            y1={0}
            y2={H}
            className={styles.histogramCursor}
          />
        )}
      </svg>
      <dl className={styles.histogramStats}>
        <dt>Mean</dt>
        <dd>{stats ? stats.mean.toFixed(2) : '—'}</dd>
        <dt>Level</dt>
        <dd>{level ?? '—'}</dd>
        <dt>Std Dev</dt>
        <dd>{stats ? stats.deviation.toFixed(2) : '—'}</dd>
        <dt>Count</dt>
        <dd>{counts && level !== null ? (counts[level] ?? 0) : '—'}</dd>
        <dt>Median</dt>
        <dd>{stats ? stats.median : '—'}</dd>
        <dt>Percentile</dt>
        <dd>{stats?.count && level !== null ? ((below / stats.count) * 100).toFixed(2) : '—'}</dd>
        <dt>Pixels</dt>
        <dd>{stats ? stats.count : '—'}</dd>
      </dl>
    </div>
  );
}
