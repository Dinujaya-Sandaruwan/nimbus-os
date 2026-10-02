import { ChartColumn, PaintBucket, Type, type LucideIcon } from 'lucide-react';
import { useMemo, useState } from 'react';

import type { ColorTheme } from '@/components/office/color';
import { Check } from '@/components/office/DialogFields';
import { TaskPane } from '@/components/office/TaskPane';
import { OFFICE_THEME } from '@/components/office/theme';

import type { Chart } from '../../shared/model/charts';
import { AxisOptions } from './AxisOptions';
import { FillLineSection } from './FillLineSection';
import {
  hasText,
  paneTitle,
  partFont,
  partShape,
  setPartFont,
  setPartShape,
  shapeKind,
} from './formatPart';
import type { ChartPart } from './geometry';
import { AXIS_LINE, GRIDLINE, seriesColor } from './palette';
import {
  LabelOptions,
  LegendOptions,
  TextOptions,
  TitleOptions,
  TrendlineOptions,
} from './PartOptions';
import type { ResolvedChart } from './resolve';
import { chartElements, samePart } from './selection';
import { SeriesOptions } from './SeriesOptions';
import styles from './FormatChartPane.module.css';

type Tab = 'fill' | 'options' | 'text';

interface Props {
  chart: Chart;
  data: ResolvedChart;
  part: ChartPart;
  theme?: ColorTheme;
  onChange: (chart: Chart) => void;
  /** The pane's element box picks another part to format, as Excel's does. */
  onPartChange: (part: ChartPart) => void;
  onClose: () => void;
}

/** The options tab's name for a part, or null when it has none. */
function optionsName(part: ChartPart): string | null {
  switch (part.kind) {
    case 'axis':
      return 'Axis Options';
    case 'series':
      return 'Series Options';
    case 'legend':
      return part.series === undefined ? 'Legend Options' : null;
    case 'dataLabels':
      return 'Label Options';
    case 'title':
    case 'axisTitle':
      return 'Title Options';
    case 'trendline':
      return 'Trendline Options';
    case 'chartArea':
      return 'Chart Options';
    default:
      return null;
  }
}

/** The colours Automatic stands for on a part, which Solid fill and Solid line start from. */
function autoColors(chart: Chart, part: ChartPart): { fill: string; line: string } {
  if (part.kind === 'series' || part.kind === 'trendline') {
    const color = seriesColor(chart.colors, part.series, chart.series.length);
    return { fill: color, line: color };
  }
  if (part.kind === 'gridlines') return { fill: 'background1', line: GRIDLINE };
  return { fill: 'background1', line: AXIS_LINE };
}

/**
 * The Format pane for a chart part, as Excel docks it at the right: a box
 * to pick the part, then Fill & Line, the part's own options and its
 * text, each a tab of collapsible sections. Every change shows at once.
 */
export function FormatChartPane({
  chart,
  data,
  part,
  theme = OFFICE_THEME,
  onChange,
  onPartChange,
  onClose,
}: Props) {
  const elements = useMemo(() => chartElements(chart, data), [chart, data]);
  const options = optionsName(part);
  const shape = shapeKind(chart, part);
  const tabs: { id: Tab; label: string; icon: LucideIcon }[] = [];
  if (shape !== 'none' || part.kind === 'chartArea')
    tabs.push({ id: 'fill', label: 'Fill & Line', icon: PaintBucket });
  if (options) tabs.push({ id: 'options', label: options, icon: ChartColumn });
  if (hasText(part)) tabs.push({ id: 'text', label: 'Text Options', icon: Type });
  const [chosen, setChosen] = useState<Tab>(options ? 'options' : 'fill');
  const tab = tabs.some((t) => t.id === chosen) ? chosen : (tabs[0]?.id ?? 'fill');
  const auto = autoColors(chart, part);
  const at = elements.findIndex((e) => samePart(e.part, part));

  return (
    <TaskPane title={paneTitle(part)} onClose={onClose}>
      <div className={styles.head}>
        <select
          className={styles.picker}
          aria-label="Chart Elements"
          value={at < 0 ? '' : String(at)}
          onChange={(event) => {
            const next = elements[Number(event.target.value)];
            if (next) onPartChange(next.part);
          }}
        >
          {at < 0 && <option value="" />}
          {elements.map((element, index) => (
            <option key={element.name} value={index}>
              {element.name}
            </option>
          ))}
        </select>
        <div className={styles.tabs} role="tablist" aria-label="Format sections">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              className={styles.tab}
              aria-selected={tab === id}
              aria-label={label}
              title={label}
              onClick={() => setChosen(id)}
            >
              <Icon size={16} />
            </button>
          ))}
        </div>
      </div>
      <div className={styles.body} role="tabpanel">
        {tab === 'fill' && shape !== 'none' && (
          <FillLineSection
            format={partShape(chart, part)}
            lineOnly={shape === 'line'}
            autoFill={auto.fill}
            autoLine={auto.line}
            theme={theme}
            onChange={(format) => onChange(setPartShape(chart, part, format))}
          />
        )}
        {tab === 'fill' && part.kind === 'chartArea' && (
          <Check
            label="Rounded corners"
            checked={Boolean(chart.roundedCorners)}
            onChange={(roundedCorners) => onChange({ ...chart, roundedCorners })}
          />
        )}
        {tab === 'options' && (
          <PartOptionsTab
            chart={chart}
            data={data}
            part={part}
            theme={theme}
            autoColor={auto.fill}
            onChange={onChange}
          />
        )}
        {tab === 'text' && (
          <TextOptions
            font={partFont(chart, part)}
            theme={theme}
            onChange={(patch) => onChange(setPartFont(chart, part, patch))}
          />
        )}
      </div>
    </TaskPane>
  );
}

function PartOptionsTab({
  chart,
  data,
  part,
  theme,
  autoColor,
  onChange,
}: {
  chart: Chart;
  data: ResolvedChart;
  part: ChartPart;
  theme: ColorTheme;
  autoColor: string;
  onChange: (chart: Chart) => void;
}) {
  switch (part.kind) {
    case 'axis':
      return <AxisOptions chart={chart} axis={part.axis} onChange={onChange} />;
    case 'series':
      return (
        <SeriesOptions
          chart={chart}
          series={part.series}
          point={part.point}
          theme={theme}
          autoColor={autoColor}
          onChange={onChange}
        />
      );
    case 'legend':
      return <LegendOptions chart={chart} onChange={onChange} />;
    case 'dataLabels':
      return <LabelOptions chart={chart} series={part.series} onChange={onChange} />;
    case 'title':
    case 'axisTitle':
      return (
        <TitleOptions
          chart={chart}
          part={part}
          automatic={
            part.kind === 'title'
              ? data.series.length === 1
                ? (data.series[0]?.name ?? 'Chart Title')
                : 'Chart Title'
              : 'Axis Title'
          }
          onChange={onChange}
        />
      );
    case 'trendline':
      return (
        <TrendlineOptions
          chart={chart}
          series={part.series}
          index={part.index}
          onChange={onChange}
        />
      );
    case 'chartArea':
      return (
        <Check
          label="Show data in hidden rows and columns"
          checked={!chart.plotVisibleOnly}
          onChange={(on) => onChange({ ...chart, plotVisibleOnly: !on })}
        />
      );
    default:
      return null;
  }
}
