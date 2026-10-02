import { memo, useId, useMemo, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import type { ColorTheme } from '@/components/office/color';
import { OFFICE_THEME } from '@/components/office/theme';

import type { Chart } from '../../shared/model/charts';
import {
  chartGeometry,
  type ChartGeometry,
  type ChartPart,
  type Mark,
  type Rect,
  type TextMark,
} from './geometry';
import { blockTop, CHART_FONT, markBox, markerPath, OPEN, r } from './geometry/shapes';
import { lineHeight } from './geometry/textMetrics';
import type { ResolvedChart } from './resolve';
import { partWithin } from './selection';
import styles from './ChartView.module.css';

interface Props {
  chart: Chart;
  data: ResolvedChart;
  width: number;
  height: number;
  theme?: ColorTheme;
  /** The part to outline with handles, as Excel shows a selected chart element. */
  selected?: ChartPart | null;
  /** A press on a part of the chart; the plot area or chart area where nothing else is. */
  onPartClick?: (part: ChartPart) => void;
  onPartDoubleClick?: (part: ChartPart) => void;
  /** Draws without tips or clicks, for gallery and dialog previews. */
  preview?: boolean;
  /** Shown this many times its laid-out size, as gallery thumbnails shrink a full-size chart. */
  scale?: number;
}

function TextBlock({ mark }: { mark: TextMark }) {
  const lh = lineHeight(mark.size);
  const top = blockTop(mark);
  // Each line's baseline sits so its capitals centre in the line.
  const baseline = (i: number) => r(top + i * lh + lh / 2 + mark.size * 0.34);
  return (
    <text
      x={r(mark.x)}
      fill={mark.color}
      fontSize={r(mark.size)}
      fontWeight={mark.bold ? 'bold' : undefined}
      fontStyle={mark.italic ? 'italic' : undefined}
      textAnchor={mark.anchor}
      transform={
        mark.rotate ? `rotate(${String(mark.rotate)} ${r(mark.x)} ${r(mark.y)})` : undefined
      }
    >
      {mark.lines.map((line, i) => {
        const runs = mark.runs?.[i];
        if (!runs) {
          return (
            <tspan key={i} x={r(mark.x)} y={baseline(i)}>
              {line}
            </tspan>
          );
        }
        // Superscripts ride up and shrink, then the next run drops back.
        const rise = r(mark.size * 0.35);
        let raised = false;
        return (
          <tspan key={i} x={r(mark.x)} y={baseline(i)}>
            {runs.map((run, k) => {
              const up = Boolean(run.superscript);
              const dy = up === raised ? undefined : up ? -rise : rise;
              raised = up;
              return (
                <tspan key={k} dy={dy} fontSize={up ? r(mark.size * 0.65) : undefined}>
                  {run.text}
                </tspan>
              );
            })}
          </tspan>
        );
      })}
    </text>
  );
}

function paintMark(mark: Mark, index: number, clip: string | undefined): ReactNode {
  const common = {
    'data-mark': index,
    opacity: mark.opacity,
    clipPath: mark.clip ? clip : undefined,
  };
  switch (mark.type) {
    case 'rect': {
      // The chart and plot areas take clicks even when they're not filled.
      const area = mark.part.kind === 'chartArea' || mark.part.kind === 'plotArea';
      return (
        <rect
          key={index}
          {...common}
          x={r(mark.x)}
          y={r(mark.y)}
          width={r(Math.max(0, mark.width))}
          height={r(Math.max(0, mark.height))}
          rx={mark.radius}
          fill={mark.fill ?? 'none'}
          stroke={mark.stroke ?? undefined}
          strokeWidth={mark.stroke ? mark.strokeWidth : undefined}
          shapeRendering={mark.part.kind === 'series' ? 'crispEdges' : undefined}
          pointerEvents={area ? 'all' : undefined}
        />
      );
    }
    case 'path':
      return (
        <path
          key={index}
          {...common}
          d={mark.d}
          fill={mark.fill ?? 'none'}
          fillOpacity={mark.fillOpacity}
          stroke={mark.stroke ?? undefined}
          strokeWidth={mark.stroke ? mark.strokeWidth : undefined}
          strokeDasharray={mark.dash}
          strokeLinejoin="round"
          pointerEvents={mark.fill ? undefined : 'stroke'}
        />
      );
    case 'marker': {
      const open = OPEN.has(mark.symbol);
      return (
        <path
          key={index}
          {...common}
          d={markerPath(mark.symbol, mark.x, mark.y, mark.size)}
          fill={open ? 'none' : (mark.fill ?? 'none')}
          stroke={(open ? (mark.stroke ?? mark.fill) : mark.stroke) ?? undefined}
          strokeWidth={mark.strokeWidth ?? (open ? 1.5 : 0.75)}
          pointerEvents={mark.fill === 'transparent' ? 'all' : undefined}
        />
      );
    }
    case 'text':
      return (
        <g key={index} {...common}>
          <TextBlock mark={mark} />
        </g>
      );
  }
}

const HANDLE = 3.5;

/** Excel's selection: a box with handles round an element, or handles on a series' points. */
function Selection({ geometry, part }: { geometry: ChartGeometry; part: ChartPart }) {
  if (part.kind === 'chartArea') return null;
  const marks = geometry.marks.filter(
    (m) => partWithin(m.part, part) && !(m.type === 'marker' && m.fill === 'transparent'),
  );
  const pointwise =
    part.kind === 'series' || part.kind === 'trendline' || part.kind === 'gridlines';
  if (pointwise) {
    const handles: { x: number; y: number }[] = [];
    const outlines: string[] = [];
    for (const mark of marks) {
      if (mark.type === 'rect')
        handles.push(
          { x: mark.x, y: mark.y },
          { x: mark.x + mark.width, y: mark.y },
          { x: mark.x, y: mark.y + mark.height },
          { x: mark.x + mark.width, y: mark.y + mark.height },
        );
      else if (mark.type === 'marker') handles.push({ x: mark.x, y: mark.y });
      else if (mark.type === 'path') outlines.push(mark.d);
    }
    // Lines without markers still show a handle at each point.
    if (!handles.length && part.kind === 'series')
      for (const mark of geometry.marks)
        if (mark.type === 'marker' && partWithin(mark.part, part)) handles.push(mark);
    return (
      <g className={styles.selection} pointerEvents="none" clipPath={undefined}>
        {handles.length === 0 &&
          outlines.map((d, i) => <path key={`o${String(i)}`} d={d} className={styles.outline} />)}
        {handles.map((h, i) => (
          <circle key={i} cx={r(h.x)} cy={r(h.y)} r={HANDLE} className={styles.handle} />
        ))}
      </g>
    );
  }
  const boxes = (part.kind === 'plotArea' ? [geometry.plot] : marks.map(markBox)).filter(
    (b): b is Rect => b !== null,
  );
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((b) => b.x)) - 2;
  const y = Math.min(...boxes.map((b) => b.y)) - 2;
  const right = Math.max(...boxes.map((b) => b.x + b.width)) + 2;
  const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + 2;
  // Elements that can be moved and sized have handles at their corners and sides.
  const sized = part.kind === 'plotArea' || part.kind === 'legend' || part.kind === 'title';
  const mid = { x: (x + right) / 2, y: (y + bottom) / 2 };
  const handles = sized
    ? [
        [x, y],
        [mid.x, y],
        [right, y],
        [right, mid.y],
        [right, bottom],
        [mid.x, bottom],
        [x, bottom],
        [x, mid.y],
      ]
    : [];
  return (
    <g className={styles.selection} pointerEvents="none">
      <rect x={r(x)} y={r(y)} width={r(right - x)} height={r(bottom - y)} className={styles.box} />
      {handles.map(([hx = 0, hy = 0], i) => (
        <circle key={i} cx={r(hx)} cy={r(hy)} r={HANDLE} className={styles.handle} />
      ))}
    </g>
  );
}

interface Tip {
  lines: string[];
  x: number;
  y: number;
}

/**
 * A chart drawn as crisp SVG from its resolved data, as Excel draws it:
 * every type and grouping, axes, gridlines, legend, labels, trendlines
 * and title. Hovering a part shows Excel's tip for it (series, point and
 * value over data); clicking reports the part, for selecting it.
 */
export const ChartView = memo(function ChartView({
  chart,
  data,
  width,
  height,
  theme = OFFICE_THEME,
  selected,
  onPartClick,
  onPartDoubleClick,
  preview,
  scale = 1,
}: Props) {
  const geometry = useMemo(
    () => chartGeometry(chart, data, width, height, theme),
    [chart, data, width, height, theme],
  );
  const id = `chart-${useId().replace(/[^\w-]/g, '')}`;
  const [tip, setTip] = useState<Tip | null>(null);

  const markAt = (event: { target: EventTarget }): Mark | undefined => {
    const element = (event.target as Element).closest('[data-mark]');
    const index = Number(element?.getAttribute('data-mark'));
    return Number.isInteger(index) ? geometry.marks[index] : undefined;
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const lines = markAt(event)?.tooltip;
    if (!lines?.length) {
      setTip(null);
      return;
    }
    setTip((now) =>
      now?.lines.join('\n') === lines.join('\n') && now.x === event.clientX
        ? now
        : { lines, x: event.clientX, y: event.clientY },
    );
  };

  const partOf = (event: { target: EventTarget }): ChartPart =>
    markAt(event)?.part ?? { kind: 'chartArea' };

  return (
    <>
      <svg
        className={styles.chart}
        width={width * scale}
        height={height * scale}
        viewBox={`0 0 ${String(width)} ${String(height)}`}
        fontFamily={CHART_FONT}
        role="img"
        aria-label={chart.name}
        pointerEvents={preview ? 'none' : undefined}
        onPointerMove={preview ? undefined : onPointerMove}
        onPointerLeave={() => setTip(null)}
        onPointerDown={(event) => {
          if (preview || event.button !== 0) return;
          setTip(null);
          onPartClick?.(partOf(event));
        }}
        onDoubleClick={(event) => {
          if (!preview) onPartDoubleClick?.(partOf(event));
        }}
      >
        <defs>
          <clipPath id={`${id}-plot`}>
            <rect
              x={geometry.plot.x - 0.5}
              y={geometry.plot.y - 0.5}
              width={geometry.plot.width + 1}
              height={geometry.plot.height + 1}
            />
          </clipPath>
        </defs>
        {geometry.marks.map((mark, i) => paintMark(mark, i, `url(#${id}-plot)`))}
        {selected && !preview && <Selection geometry={geometry} part={selected} />}
      </svg>
      {tip &&
        createPortal(
          <div role="tooltip" className={styles.tip} style={{ left: tip.x + 12, top: tip.y + 18 }}>
            {tip.lines.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
});
