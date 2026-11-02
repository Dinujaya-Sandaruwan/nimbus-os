import type { DrawingAnchor } from '../../shared/model/anchor';
import {
  createAxis,
  createChart,
  isPieType,
  isXYType,
  type Chart,
  type ChartGrouping,
  type ChartSeries,
  type ChartType,
  type ScatterStyle,
} from '../../shared/model/charts';

/**
 * The chart subtypes Insert Chart's All Charts tab lists, by family, and
 * turning a chart into one of them (Change Chart Type).
 */

export type ChartFamily = 'column' | 'line' | 'pie' | 'bar' | 'area' | 'xy' | 'radar' | 'combo';

export type ComboKind = 'columnLine' | 'columnLineSecondary' | 'areaColumn';

export interface ChartKind {
  id: string;
  family: ChartFamily;
  label: string;
  type: ChartType;
  grouping: ChartGrouping;
  markers?: boolean;
  scatterStyle?: ScatterStyle;
  radarStyle?: 'standard' | 'marker' | 'filled';
  combo?: ComboKind;
}

export const CHART_FAMILIES: readonly { id: ChartFamily; label: string }[] = [
  { id: 'column', label: 'Column' },
  { id: 'line', label: 'Line' },
  { id: 'pie', label: 'Pie' },
  { id: 'bar', label: 'Bar' },
  { id: 'area', label: 'Area' },
  { id: 'xy', label: 'X Y (Scatter)' },
  { id: 'radar', label: 'Radar' },
  { id: 'combo', label: 'Combo' },
];

/** A family's three groupings, as "Clustered Column", "Stacked Column", "100% Stacked Column". */
const stackedKinds = (
  family: ChartFamily,
  type: ChartType,
  noun: string,
  first: ChartGrouping,
  extra: Partial<ChartKind> = {},
): ChartKind[] =>
  ([first, 'stacked', 'percentStacked'] as const).map((grouping) => ({
    id: `${grouping}-${type}${extra.markers ? '-markers' : ''}`,
    family,
    label:
      grouping === 'stacked'
        ? `Stacked ${noun}`
        : grouping === 'percentStacked'
          ? `100% Stacked ${noun}`
          : grouping === 'clustered'
            ? `Clustered ${noun}`
            : noun,
    type,
    grouping,
    ...extra,
  }));

/** Every subtype, in the order the All Charts tab shows them. */
export const CHART_KINDS: readonly ChartKind[] = [
  ...stackedKinds('column', 'column', 'Column', 'clustered'),
  ...stackedKinds('line', 'line', 'Line', 'standard'),
  ...stackedKinds('line', 'line', 'Line with Markers', 'standard', { markers: true }),
  { id: 'pie', family: 'pie', label: 'Pie', type: 'pie', grouping: 'standard' },
  { id: 'doughnut', family: 'pie', label: 'Doughnut', type: 'doughnut', grouping: 'standard' },
  ...stackedKinds('bar', 'bar', 'Bar', 'clustered'),
  ...stackedKinds('area', 'area', 'Area', 'standard'),
  {
    id: 'scatter',
    family: 'xy',
    label: 'Scatter',
    type: 'scatter',
    grouping: 'standard',
    scatterStyle: 'marker',
  },
  {
    id: 'scatterSmoothMarker',
    family: 'xy',
    label: 'Scatter with Smooth Lines and Markers',
    type: 'scatter',
    grouping: 'standard',
    scatterStyle: 'smoothMarker',
  },
  {
    id: 'scatterSmooth',
    family: 'xy',
    label: 'Scatter with Smooth Lines',
    type: 'scatter',
    grouping: 'standard',
    scatterStyle: 'smooth',
  },
  {
    id: 'scatterLineMarker',
    family: 'xy',
    label: 'Scatter with Straight Lines and Markers',
    type: 'scatter',
    grouping: 'standard',
    scatterStyle: 'lineMarker',
  },
  {
    id: 'scatterLine',
    family: 'xy',
    label: 'Scatter with Straight Lines',
    type: 'scatter',
    grouping: 'standard',
    scatterStyle: 'line',
  },
  { id: 'bubble', family: 'xy', label: 'Bubble', type: 'bubble', grouping: 'standard' },
  {
    id: 'radar',
    family: 'radar',
    label: 'Radar',
    type: 'radar',
    grouping: 'standard',
    radarStyle: 'standard',
  },
  {
    id: 'radarMarker',
    family: 'radar',
    label: 'Radar with Markers',
    type: 'radar',
    grouping: 'standard',
    radarStyle: 'marker',
  },
  {
    id: 'radarFilled',
    family: 'radar',
    label: 'Filled Radar',
    type: 'radar',
    grouping: 'standard',
    radarStyle: 'filled',
  },
  {
    id: 'comboColumnLine',
    family: 'combo',
    label: 'Clustered Column - Line',
    type: 'column',
    grouping: 'clustered',
    combo: 'columnLine',
  },
  {
    id: 'comboColumnLineSecondary',
    family: 'combo',
    label: 'Clustered Column - Line on Secondary Axis',
    type: 'column',
    grouping: 'clustered',
    combo: 'columnLineSecondary',
  },
  {
    id: 'comboAreaColumn',
    family: 'combo',
    label: 'Stacked Area - Clustered Column',
    type: 'area',
    grouping: 'stacked',
    combo: 'areaColumn',
  },
];

export function chartKind(id: string): ChartKind | undefined {
  return CHART_KINDS.find((kind) => kind.id === id);
}

/** The subtype a chart is drawn as, for highlighting it in Change Chart Type. */
export function kindOfChart(chart: Chart): ChartKind | undefined {
  const types = new Set(chart.series.map((s) => s.type ?? chart.type));
  if (types.size > 1 || chart.series.some((s) => s.secondary)) {
    const secondary = chart.series.some((s) => s.secondary);
    if (chart.type === 'area') return chartKind('comboAreaColumn');
    return chartKind(secondary ? 'comboColumnLineSecondary' : 'comboColumnLine');
  }
  const type = [...types][0] ?? chart.type;
  return CHART_KINDS.find(
    (kind) =>
      !kind.combo &&
      kind.type === type &&
      (isPieType(type) || isXYType(type) || type === 'radar' || kind.grouping === chart.grouping) &&
      (type !== 'line' || Boolean(kind.markers) === Boolean(chart.markers)) &&
      (type !== 'scatter' || kind.scatterStyle === (chart.scatterStyle ?? 'marker')) &&
      (type !== 'radar' || kind.radarStyle === (chart.radarStyle ?? 'standard')),
  );
}

/** Series types for a combo: the last series (or the second half) as lines or columns. */
function comboSeries(series: readonly ChartSeries[], combo: ComboKind): ChartSeries[] {
  const split = series.length > 1 ? Math.max(1, Math.floor(series.length / 2)) : series.length;
  return series.map((s, i) => {
    const { type: _type, secondary: _secondary, ...rest } = s;
    if (i < split) return combo === 'areaColumn' ? { ...rest, type: 'area' } : { ...rest };
    if (combo === 'areaColumn') return { ...rest, type: 'column' };
    return {
      ...rest,
      type: 'line',
      ...(combo === 'columnLineSecondary' ? { secondary: true } : {}),
    };
  });
}

/**
 * `chart` turned into subtype `kind`, keeping its data, titles and
 * formatting; axes are rebuilt when it moves to or from X Y charts, whose
 * horizontal axis holds values.
 */
export function applyKind(chart: Chart, kind: ChartKind): Chart {
  const next: Chart = { ...chart, type: kind.type, grouping: kind.grouping };
  delete next.markers;
  delete next.scatterStyle;
  delete next.radarStyle;
  if (kind.markers) next.markers = true;
  if (kind.scatterStyle) next.scatterStyle = kind.scatterStyle;
  if (kind.radarStyle) next.radarStyle = kind.radarStyle;
  next.series = kind.combo
    ? comboSeries(chart.series, kind.combo)
    : chart.series.map(({ type: _type, secondary: _secondary, ...rest }) => rest);
  if (kind.combo === 'columnLineSecondary')
    next.secondaryValueAxis ??= { ...createAxis('value'), majorGridlines: false };
  else if (!next.series.some((s) => s.secondary)) {
    delete next.secondaryValueAxis;
    delete next.secondaryCategoryAxis;
  }
  if (isXYType(kind.type) !== isXYType(chart.type)) {
    next.categoryAxis = isXYType(kind.type)
      ? { ...createAxis('value'), majorGridlines: true, title: chart.categoryAxis.title }
      : { ...createAxis('category'), title: chart.categoryAxis.title };
  }
  // A pie shows a legend of its slices; a one-series chart of other types none.
  if (isPieType(kind.type) && chart.legend === null) next.legend = { position: 'bottom' };
  if (isPieType(kind.type) !== isPieType(chart.type)) delete next.varyColors;
  return next;
}

/** A new chart of subtype `kind` (Insert > Charts). */
export function createChartOfKind(
  id: number,
  anchor: DrawingAnchor,
  kind: ChartKind,
  series: ChartSeries[],
): Chart {
  const chart = createChart(id, anchor, kind.type, kind.grouping, series);
  return applyKind(chart, kind);
}
