import type { ColorTheme } from '@/components/office/color';
import { OFFICE_THEME } from '@/components/office/theme';

import { isPieType, type Chart } from '../../../shared/model/charts';
import type { ResolvedChart } from '../resolve';
import { barMarks } from './bars';
import { layoutCartesian } from './cartesian';
import { layoutFrame } from './frame';
import { dataLabelMarks, labelPositionFor, labelsFor } from './labels';
import { areaMarks, bubbleMarks, lineMarks, scatterMarks } from './lines';
import { chartPaint } from './paint';
import { pieMarks } from './pie';
import { radarMarks } from './radar';
import { trendlineMarks } from './trendlines';
import type { ChartGeometry, Mark, Plotted, PlottedPoint } from './types';

export type * from './types';
export { axisName } from './cartesian';
export { chartTitleText, legendEntries } from './frame';
export { chartPaint, type ChartPaint } from './paint';

/**
 * A chart laid out at `width` × `height` pixels from its resolved data:
 * every mark ChartView paints, in painting order, each tagged with the
 * part of the chart it belongs to and its hover text.
 */
export function chartGeometry(
  chart: Chart,
  data: ResolvedChart,
  width: number,
  height: number,
  theme: ColorTheme = OFFICE_THEME,
): ChartGeometry {
  const paint = chartPaint(chart, theme);
  const frame = layoutFrame(chart, data, paint, width, height);
  const marks: Mark[] = [...frame.marks];
  const points: PlottedPoint[] = [];

  if (isPieType(chart.type)) {
    // Labels outside the slices need room round the pie.
    const outside = data.series.some((_, i) => {
      if (!labelsFor(chart, i)) return false;
      const position = chart.series[i]?.dataLabels?.position ?? chart.dataLabels?.position;
      return (position ?? labelPositionFor(chart, i)) !== 'center';
    });
    const pie = pieMarks(chart, data, paint, frame.inner, outside ? 24 : 0);
    marks.push(...pie.marks);
    marks.push(...dataLabelMarks(chart, data, paint, pie.points));
    return { width, height, plot: pie.plot, marks };
  }

  if (chart.type === 'radar') {
    const radar = radarMarks(chart, data, paint, frame.inner);
    marks.push(...radar.marks.map(clipSeries), ...radar.front);
    marks.push(...dataLabelMarks(chart, data, paint, radar.points));
    return { width, height, plot: radar.plot, marks };
  }

  const layout = layoutCartesian(chart, data, paint, frame.inner);
  marks.push(...layout.back);
  const add = (plotted: Plotted) => {
    marks.push(...plotted.marks.map(clipSeries));
    points.push(...plotted.points);
  };
  if (chart.type === 'scatter') add(scatterMarks(chart, data, paint, layout));
  else if (chart.type === 'bubble') add(bubbleMarks(chart, data, paint, layout));
  for (const group of layout.groups) {
    if (group.type === 'column' || group.type === 'bar')
      add(barMarks(chart, data, paint, layout, group));
    else if (group.type === 'area') add(areaMarks(chart, data, paint, layout, group));
    else add(lineMarks(chart, data, paint, layout, group));
  }
  marks.push(...layout.front);
  marks.push(...trendlineMarks(chart, data, paint, layout));
  marks.push(...dataLabelMarks(chart, data, paint, points));
  return { width, height, plot: layout.plot, marks };
}

/** Series marks stay inside the plot area. */
function clipSeries(mark: Mark): Mark {
  return mark.part.kind === 'series' ? { ...mark, clip: true } : mark;
}
