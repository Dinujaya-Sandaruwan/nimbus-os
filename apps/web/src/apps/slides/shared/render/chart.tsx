/** Charts drawn as SVG from a chart's own numbers. */
import { colorHex, fontName, masterOf } from '../model/resolve';
import type { ChartElement, Deck, Master, Surface } from '../model/types';

import { fontStack } from './fonts';

const ACCENTS = ['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'];

export const seriesColor = (chart: ChartElement, index: number, master: Master): string =>
  colorHex(chart.series[index]?.color ?? ACCENTS[index % ACCENTS.length], master);

/** Tick steps of 1, 2 or 5 times a power of ten. */
export function niceScale(
  min: number,
  max: number,
  count = 5,
): { lo: number; hi: number; step: number } {
  if (min === max) max = min + 1;
  const raw = (max - min) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / power;
  const step = (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * power;
  return { lo: Math.floor(min / step) * step, hi: Math.ceil(max / step) * step, step };
}

const format = (value: number) =>
  Math.abs(value) >= 1000 || Number.isInteger(value)
    ? value.toLocaleString('en', { maximumFractionDigits: 1 })
    : String(Math.round(value * 100) / 100);

function arc(cx: number, cy: number, r: number, inner: number, from: number, to: number): string {
  const sweep = Math.min(to - from, Math.PI * 2 - 0.0001);
  const end = from + sweep;
  const large = sweep > Math.PI ? 1 : 0;
  const px = (radius: number, angle: number) =>
    `${cx + radius * Math.cos(angle)} ${cy + radius * Math.sin(angle)}`;
  return inner > 0
    ? `M${px(r, from)}A${r} ${r} 0 ${large} 1 ${px(r, end)}L${px(inner, end)}A${inner} ${inner} 0 ${large} 0 ${px(inner, from)}Z`
    : `M${cx} ${cy}L${px(r, from)}A${r} ${r} 0 ${large} 1 ${px(r, end)}Z`;
}

interface Props {
  deck: Deck;
  surface: Surface;
  chart: ChartElement;
}

export function ChartView({ deck, surface, chart }: Props) {
  const master = masterOf(deck, surface);
  const { w, h } = chart;
  const ink = colorHex('text1+25', master);
  const grid = colorHex('text1+85', master);
  const round = chart.chartType === 'pie' || chart.chartType === 'doughnut';
  const font = fontStack(fontName('+mn-lt', master));
  const size = Math.max(9, Math.min(14, Math.min(w, h) / 24));
  const entries = round
    ? chart.categories.map((text, index) => ({
        text,
        color: colorHex(
          chart.series[0]?.color && chart.series.length > 1
            ? chart.series[0].color
            : ACCENTS[index % 6],
          master,
        ),
      }))
    : chart.series.map((series, index) => ({
        text: series.name,
        color: seriesColor(chart, index, master),
      }));

  const top = chart.title ? size * 2.6 : size * 0.8;
  const legendSide = chart.legend === 'r' || chart.legend === 'l';
  const legendH = chart.legend === 'b' || chart.legend === 't' ? size * 2 : 0;
  const longest = entries.reduce((sum, entry) => Math.max(sum, entry.text.length), 0);
  const legendW = legendSide ? Math.min(w * 0.35, longest * size * 0.55 + size * 2) : 0;
  const box = {
    x: chart.legend === 'l' ? legendW : 0,
    y: top + (chart.legend === 't' ? legendH : 0),
    w: w - legendW,
    h: h - top - legendH,
  };

  return (
    <svg width={w} height={h} style={{ position: 'absolute', inset: 0, fontFamily: font }}>
      {chart.title && (
        <text x={w / 2} y={size * 1.7} textAnchor="middle" fontSize={size * 1.4} fill={ink}>
          {chart.title}
        </text>
      )}
      {round ? (
        <Round chart={chart} box={box} size={size} ink={ink} master={master} />
      ) : (
        <Axes chart={chart} box={box} size={size} ink={ink} grid={grid} master={master} />
      )}
      {chart.legend !== 'none' && (
        <Legend
          entries={entries}
          legend={chart.legend}
          size={size}
          ink={ink}
          w={w}
          h={h}
          top={top}
          legendW={legendW}
        />
      )}
    </svg>
  );
}

interface LegendProps {
  entries: { text: string; color: string }[];
  legend: ChartElement['legend'];
  size: number;
  ink: string;
  w: number;
  h: number;
  top: number;
  legendW: number;
}

function Legend({ entries, legend, size, ink, w, h, top, legendW }: LegendProps) {
  if (legend === 'r' || legend === 'l') {
    const x = legend === 'r' ? w - legendW + size * 0.5 : size * 0.5;
    const start = top + (h - top - entries.length * size * 1.6) / 2;
    return (
      <g fontSize={size} fill={ink}>
        {entries.map((entry, index) => (
          <g key={index} transform={`translate(${x} ${start + index * size * 1.6})`}>
            <rect width={size * 0.7} height={size * 0.7} y={size * 0.2} fill={entry.color} />
            <text x={size} y={size * 0.85}>
              {entry.text}
            </text>
          </g>
        ))}
      </g>
    );
  }
  const widths = entries.map((entry) => size * 1.5 + entry.text.length * size * 0.55);
  const total = widths.reduce((a, b) => a + b, 0);
  const start = Math.max(0, (w - total) / 2);
  const y = legend === 'b' ? h - size * 1.5 : top;
  return (
    <g fontSize={size} fill={ink}>
      {entries.map((entry, index) => {
        const at = start + widths.slice(0, index).reduce((a, b) => a + b, 0);
        return (
          <g key={index} transform={`translate(${at} ${y})`}>
            <rect width={size * 0.7} height={size * 0.7} y={size * 0.2} fill={entry.color} />
            <text x={size} y={size * 0.85}>
              {entry.text}
            </text>
          </g>
        );
      })}
    </g>
  );
}

interface PartProps {
  chart: ChartElement;
  box: { x: number; y: number; w: number; h: number };
  size: number;
  ink: string;
  master: Master;
}

function Round({ chart, box, size, ink, master }: PartProps) {
  const values = chart.series[0]?.values ?? [];
  const total = values.reduce((sum, value) => sum + Math.max(0, value), 0) || 1;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const r = Math.max(10, Math.min(box.w, box.h) / 2 - size * 0.5);
  const inner = chart.chartType === 'doughnut' ? r * 0.55 : 0;
  const angleAt = (index: number) =>
    -Math.PI / 2 +
    (values.slice(0, index).reduce((a, b) => a + Math.max(0, b), 0) / total) * Math.PI * 2;
  return (
    <g>
      {values.map((value, index) => {
        const from = angleAt(index);
        const to = angleAt(index + 1);
        const mid = (from + to) / 2;
        const at2 = inner ? (r + inner) / 2 : r * 0.68;
        return (
          <g key={index}>
            <path
              d={arc(cx, cy, r, inner, from, to)}
              fill={colorHex(ACCENTS[index % 6], master)}
              stroke={colorHex('background1', master)}
            />
            {chart.labels && (
              <text
                x={cx + at2 * Math.cos(mid)}
                y={cy + at2 * Math.sin(mid) + size * 0.35}
                textAnchor="middle"
                fontSize={size}
                fill={ink === '#000000' ? '#fff' : colorHex('background1', master)}
              >
                {Math.round((value / total) * 100)}%
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

function Axes({ chart, box, size, ink, grid, master }: PartProps & { grid: string }) {
  const horizontal = chart.chartType === 'bar';
  const stacked = chart.grouping === 'stacked' || chart.grouping === 'percent';
  const percent = chart.grouping === 'percent';
  const count = chart.categories.length;
  const totals = chart.categories.map((_, c) =>
    chart.series.reduce((sum, series) => sum + Math.abs(series.values[c] ?? 0), 0),
  );
  const value = (s: number, c: number) => {
    const raw = chart.series[s]?.values[c] ?? 0;
    return percent ? (raw / ((totals[c] ?? 0) || 1)) * 100 : raw;
  };
  let lo = 0;
  let hi = 0;
  chart.categories.forEach((_, c) => {
    let sum = 0;
    chart.series.forEach((__, s) => {
      const each = value(s, c);
      sum = stacked ? sum + each : each;
      lo = Math.min(lo, sum);
      hi = Math.max(hi, sum);
    });
  });
  const scale = percent ? { lo: 0, hi: 100, step: 20 } : niceScale(lo, hi);
  const labelW = horizontal
    ? Math.min(
        box.w * 0.3,
        chart.categories.reduce((m, t) => Math.max(m, t.length), 0) * size * 0.55 + 6,
      )
    : `${format(scale.hi)}${percent ? '%' : ''}`.length * size * 0.6 + 8;
  const plot = {
    x: box.x + labelW,
    y: box.y + 2,
    w: Math.max(10, box.w - labelW - size * 0.6),
    h: Math.max(10, box.h - (horizontal ? size * 1.6 : size * 1.8)),
  };
  const toV = (each: number) => {
    const t = (each - scale.lo) / (scale.hi - scale.lo);
    return horizontal ? plot.x + t * plot.w : plot.y + plot.h - t * plot.h;
  };
  const ticks: number[] = [];
  for (let tick = scale.lo; tick <= scale.hi + scale.step / 2; tick += scale.step) ticks.push(tick);
  const band = (horizontal ? plot.h : plot.w) / Math.max(1, count);
  const series = chart.series.length || 1;

  const marks: React.ReactNode[] = [];
  if (chart.chartType === 'column' || chart.chartType === 'bar') {
    const barBand = band * 0.7;
    const thick = stacked ? barBand : barBand / series;
    chart.categories.forEach((_, c) => {
      let base = 0;
      chart.series.forEach((__, s) => {
        const each = value(s, c);
        const from = stacked ? base : 0;
        const to = from + each;
        base = to;
        const offset = c * band + band * 0.15 + (stacked ? 0 : s * thick);
        const color = seriesColor(chart, s, master);
        const a = toV(from);
        const b = toV(to);
        const rect = horizontal
          ? { x: Math.min(a, b), y: plot.y + offset, width: Math.abs(b - a), height: thick }
          : { x: plot.x + offset, y: Math.min(a, b), width: thick, height: Math.abs(b - a) };
        marks.push(<rect key={`${s}:${c}`} {...rect} fill={color} />);
        if (chart.labels)
          marks.push(
            <text
              key={`t${s}:${c}`}
              x={horizontal ? Math.max(a, b) + 3 : rect.x + thick / 2}
              y={horizontal ? rect.y + thick / 2 + size * 0.35 : Math.min(a, b) - 3}
              textAnchor={horizontal ? 'start' : 'middle'}
              fontSize={size * 0.85}
              fill={ink}
            >
              {format(chart.series[s]?.values[c] ?? 0)}
            </text>,
          );
      });
    });
  } else {
    const baseline = chart.categories.map(() => 0);
    chart.series.forEach((_, s) => {
      const points = chart.categories.map((__, c) => {
        const each = value(s, c) + (stacked ? (baseline[c] ?? 0) : 0);
        return [plot.x + c * band + band / 2, toV(each)] as const;
      });
      const color = seriesColor(chart, s, master);
      const line = points.map(([x, y]) => `${x} ${y}`).join('L');
      if (chart.chartType === 'area') {
        const under = stacked
          ? [...points]
              .reverse()
              .map(([x], index) => `${x} ${toV(baseline[count - 1 - index] ?? 0)}`)
              .join('L')
          : `${points[count - 1]?.[0] ?? 0} ${toV(0)}L${points[0]?.[0] ?? 0} ${toV(0)}`;
        marks.push(
          <path
            key={`a${s}`}
            d={`M${line}L${under}Z`}
            fill={color}
            fillOpacity={stacked ? 1 : 0.75}
          />,
        );
      } else {
        marks.push(
          <path
            key={`l${s}`}
            d={`M${line}`}
            fill="none"
            stroke={color}
            strokeWidth={Math.max(1.5, size / 5)}
          />,
        );
        points.forEach(([x, y], c) => {
          marks.push(<circle key={`p${s}:${c}`} cx={x} cy={y} r={size / 4} fill={color} />);
          if (chart.labels)
            marks.push(
              <text
                key={`t${s}:${c}`}
                x={x}
                y={y - size * 0.5}
                textAnchor="middle"
                fontSize={size * 0.85}
                fill={ink}
              >
                {format(chart.series[s]?.values[c] ?? 0)}
              </text>,
            );
        });
      }
      if (stacked)
        chart.categories.forEach((__, c) => {
          baseline[c] = (baseline[c] ?? 0) + value(s, c);
        });
    });
  }

  return (
    <g fontSize={size} fill={ink}>
      {ticks.map((tick) => {
        const at = toV(tick);
        return horizontal ? (
          <g key={tick}>
            <line x1={at} x2={at} y1={plot.y} y2={plot.y + plot.h} stroke={grid} />
            <text x={at} y={plot.y + plot.h + size * 1.2} textAnchor="middle">
              {format(tick)}
              {percent ? '%' : ''}
            </text>
          </g>
        ) : (
          <g key={tick}>
            <line x1={plot.x} x2={plot.x + plot.w} y1={at} y2={at} stroke={grid} />
            <text x={plot.x - 5} y={at + size * 0.35} textAnchor="end">
              {format(tick)}
              {percent ? '%' : ''}
            </text>
          </g>
        );
      })}
      {marks}
      {chart.categories.map((category, c) =>
        horizontal ? (
          <text
            key={c}
            x={plot.x - 5}
            y={plot.y + c * band + band / 2 + size * 0.35}
            textAnchor="end"
          >
            {category}
          </text>
        ) : (
          <text
            key={c}
            x={plot.x + c * band + band / 2}
            y={plot.y + plot.h + size * 1.3}
            textAnchor="middle"
          >
            {category}
          </text>
        ),
      )}
    </g>
  );
}
