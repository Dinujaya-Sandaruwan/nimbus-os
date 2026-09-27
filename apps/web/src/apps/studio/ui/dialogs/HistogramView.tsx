/**
 * A histogram drawn as a filled silhouette, with optional markers for
 * input levels or a threshold.
 */
import { GRAPH_COLORS, histogramPath, type GraphColor } from './graph-paths';
import styles from './graphs.module.css';

interface Props {
  counts: Uint32Array;
  markers?: number[];
  color: GraphColor;
}

const W = 256;
const H = 100;

export function HistogramView({ counts, markers = [], color }: Props) {
  return (
    <svg className={styles.graph} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
      <path
        d={histogramPath(counts, W, H)}
        fill={color ? GRAPH_COLORS[color] : 'currentColor'}
        opacity={0.7}
      />
      {markers.map((level, i) => (
        <line
          key={i}
          x1={(level / 255) * W}
          x2={(level / 255) * W}
          y1={0}
          y2={H}
          className={styles.marker}
        />
      ))}
    </svg>
  );
}
