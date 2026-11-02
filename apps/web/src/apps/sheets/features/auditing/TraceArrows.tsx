import type { PaneGeometry } from '../../shared/grid/contracts';
import { useSheetsStore } from '../../shared/store/store';

import { useArrows, type Arrow } from './commands';

const BLUE = '#2b6fd6';
const RED = '#d13438';
const DARK = '#333';

/**
 * The tracer arrows on a sheet, as Formula Auditing draws them: a blue box
 * round a range read, a dot where a line starts and a head where it lands,
 * red from a cell with an error, and dashed with a sheet mark when the
 * other end is on another sheet. A GridOverlay: the app hands it to the grid.
 */
export function TraceArrows({ pane }: { pane: PaneGeometry }) {
  const store = useSheetsStore();
  const arrows = useArrows(store);
  if (arrows.length === 0) return null;
  return (
    <svg
      aria-hidden
      data-trace-arrows=""
      width={pane.width}
      height={pane.height}
      style={{ position: 'absolute', left: 0, top: 0, overflow: 'hidden', pointerEvents: 'none' }}
    >
      <defs>
        {[BLUE, RED, DARK].map((color) => (
          <marker
            key={color}
            id={`trace-head-${color.slice(1)}`}
            markerWidth="9"
            markerHeight="9"
            refX="8"
            refY="4"
            orient="auto"
          >
            <path d="M0 0 L8 4 L0 8 z" fill={color} />
          </marker>
        ))}
      </defs>
      {arrows.map((arrow, index) => (
        <Line key={index} arrow={arrow} pane={pane} />
      ))}
    </svg>
  );
}

function Line({ arrow, pane }: { arrow: Arrow; pane: PaneGeometry }) {
  const to = pane.rect({
    top: arrow.to.row,
    left: arrow.to.col,
    bottom: arrow.to.row,
    right: arrow.to.col,
  });
  const toX = to.left + to.width / 2;
  const toY = to.top + to.height / 2;
  const color = arrow.offSheet ? DARK : arrow.error ? RED : BLUE;
  const head = `url(#trace-head-${color.slice(1)})`;
  if (arrow.offSheet) {
    const fromX = toX - 44;
    const fromY = toY - 30;
    return (
      <g>
        <line
          x1={fromX}
          y1={fromY}
          x2={toX}
          y2={toY}
          stroke={color}
          strokeWidth={1}
          strokeDasharray="3 2"
          markerEnd={head}
        />
        <rect x={fromX - 8} y={fromY - 6} width={16} height={12} fill="#fff" stroke={color} />
        <path
          d={`M${String(fromX - 8)} ${String(fromY - 2)}h16M${String(fromX - 8)} ${String(fromY + 2)}h16M${String(fromX - 3)} ${String(fromY - 6)}v12`}
          stroke={color}
          strokeWidth={0.75}
        />
      </g>
    );
  }
  const from = pane.rect(arrow.from);
  const single = arrow.from.top === arrow.from.bottom && arrow.from.left === arrow.from.right;
  const fromX = from.left + (single ? from.width / 2 : Math.min(from.width / 2, 12));
  const fromY = from.top + (single ? from.height / 2 : Math.min(from.height / 2, 8));
  return (
    <g>
      {!single && (
        <rect
          x={from.left}
          y={from.top}
          width={from.width}
          height={from.height}
          fill="none"
          stroke={color}
          strokeWidth={1.5}
        />
      )}
      <circle cx={fromX} cy={fromY} r={2.5} fill={color} />
      <line
        x1={fromX}
        y1={fromY}
        x2={toX}
        y2={toY}
        stroke={color}
        strokeWidth={1.25}
        markerEnd={head}
      />
    </g>
  );
}
