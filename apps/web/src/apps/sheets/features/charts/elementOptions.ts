import { isPieType, type Chart, type LabelPosition } from '../../shared/model/charts';
import { axisLabel, hasElement, setElement, type AxisWhich, type ChartElement } from './editChart';

/**
 * The choices behind each arrow in the Chart Elements "+" fly-out: which
 * axis, where the legend or labels go, which trendline.
 */

/** One choice on an element's arrow menu: ticked when `on`, applying `apply` when picked. */
export interface ElementOption {
  label: string;
  on: boolean;
  apply: (chart: Chart) => Chart;
}

const axisOn = (chart: Chart, which: AxisWhich) =>
  which === 'category' ? chart.categoryAxis : chart.valueAxis;

/** "Horizontal" or "Vertical": which way a gridline across `which`'s ticks runs. */
function gridDirection(chart: Chart, which: AxisWhich): string {
  return axisLabel(chart, which).includes('Horizontal') ? 'Vertical' : 'Horizontal';
}

/** Where data labels can go on this chart, as the Data Labels arrow lists them. */
export function labelPositionsFor(chart: Chart): [LabelPosition, string][] {
  if (isPieType(chart.type))
    return chart.type === 'doughnut'
      ? [['center', 'Show']]
      : [
          ['center', 'Center'],
          ['insideEnd', 'Inside End'],
          ['outsideEnd', 'Outside End'],
          ['bestFit', 'Best Fit'],
        ];
  if ((chart.type === 'column' || chart.type === 'bar') && chart.grouping === 'clustered')
    return [
      ['center', 'Center'],
      ['insideEnd', 'Inside End'],
      ['insideBase', 'Inside Base'],
      ['outsideEnd', 'Outside End'],
    ];
  if (chart.type === 'column' || chart.type === 'bar')
    return [
      ['center', 'Center'],
      ['insideEnd', 'Inside End'],
      ['insideBase', 'Inside Base'],
    ];
  if (chart.type === 'area' || chart.type === 'radar') return [['center', 'Show']];
  return [
    ['center', 'Center'],
    ['left', 'Left'],
    ['right', 'Right'],
    ['above', 'Above'],
    ['below', 'Below'],
  ];
}

/** The choices on an element's arrow menu in the "+" fly-out. */
export function elementOptions(chart: Chart, element: ChartElement): ElementOption[] {
  const axes: AxisWhich[] = ['category', 'value'];
  switch (element) {
    case 'axes':
      return axes.map((which) => ({
        label: axisLabel(chart, which),
        on: axisOn(chart, which).visible,
        apply: (c) => setElement(c, 'axes', !axisOn(c, which).visible, which),
      }));
    case 'axisTitles':
      return axes.map((which) => ({
        label: axisLabel(chart, which),
        on: Boolean(axisOn(chart, which).title),
        apply: (c) => setElement(c, 'axisTitles', !axisOn(c, which).title, which),
      }));
    case 'chartTitle':
      return [
        {
          label: 'Above Chart',
          on: Boolean(chart.title) && !chart.title?.overlay,
          apply: (c) => setElement(c, 'chartTitle', true),
        },
        {
          label: 'Centered Overlay',
          on: Boolean(chart.title?.overlay),
          apply: (c) => setElement(c, 'chartTitle', true, 'overlay'),
        },
      ];
    case 'dataLabels':
      return labelPositionsFor(chart).map(([position, label]) => ({
        label,
        on: hasElement(chart, 'dataLabels') && chart.dataLabels?.position === position,
        apply: (c) => setElement(c, 'dataLabels', true, position),
      }));
    case 'gridlines':
      return (['major', 'minor'] as const).flatMap((size) =>
        [...axes].reverse().map((which) => {
          const key = size === 'major' ? 'majorGridlines' : 'minorGridlines';
          const label = `Primary ${size === 'major' ? 'Major' : 'Minor'} ${gridDirection(chart, which)}`;
          return {
            label,
            on: axisOn(chart, which)[key],
            apply: (c: Chart) => {
              const axisKey = which === 'category' ? 'categoryAxis' : 'valueAxis';
              return { ...c, [axisKey]: { ...c[axisKey], [key]: !c[axisKey][key] } };
            },
          };
        }),
      );
    case 'legend':
      return (
        [
          ['right', 'Right'],
          ['top', 'Top'],
          ['left', 'Left'],
          ['bottom', 'Bottom'],
        ] as const
      ).map(([position, label]) => ({
        label,
        on: chart.legend?.position === position,
        apply: (c) => setElement(c, 'legend', true, position),
      }));
    case 'trendline': {
      const first = chart.series[0]?.trendlines?.[0];
      return [
        {
          label: 'Linear',
          on: first?.type === 'linear' && !first.forward,
          apply: (c) => setElement(c, 'trendline', true, 'linear'),
        },
        {
          label: 'Exponential',
          on: first?.type === 'exponential',
          apply: (c) => setElement(c, 'trendline', true, 'exponential'),
        },
        {
          label: 'Linear Forecast',
          on: first?.type === 'linear' && Boolean(first.forward),
          apply: (c) => {
            const next = setElement(c, 'trendline', true, 'linear');
            return {
              ...next,
              series: next.series.map((s, i) =>
                i === 0 ? { ...s, trendlines: [{ type: 'linear' as const, forward: 2 }] } : s,
              ),
            };
          },
        },
        {
          label: 'Two Period Moving Average',
          on: first?.type === 'movingAverage',
          apply: (c) => setElement(c, 'trendline', true, 'movingAverage'),
        },
      ];
    }
  }
}
