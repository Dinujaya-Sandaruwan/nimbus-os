import {
  ChartArea,
  ChartBar,
  ChartColumn,
  ChartLine,
  ChartNoAxesCombined,
  ChartPie,
  ChartScatter,
  Radar,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';

import type { ColorTheme } from '@/components/office/color';
import { Dialog } from '@/components/office/Dialog';
import { OFFICE_THEME } from '@/components/office/theme';

import type { Chart, ChartType } from '../../shared/model/charts';
import type { Workbook } from '../../shared/model/workbook';
import {
  CHART_FAMILIES,
  CHART_KINDS,
  chartKind,
  kindOfChart,
  type ChartFamily,
  type ChartKind,
} from './chartKinds';
import { ChartView } from './ChartView';
import type { PlotBy } from './detectSeries';
import {
  canCombine,
  chartAsKind,
  chartLayout,
  COMBO_SERIES_TYPES,
  kindDescription,
  plotChoices,
  setSeriesSecondary,
  setSeriesType,
  type ChartSource,
} from './insertChart';
import { recommendCharts } from './recommend';
import { resolveChart, seriesName } from './resolve';
import styles from './InsertChartDialog.module.css';

const FAMILY_ICONS: Record<ChartFamily, LucideIcon> = {
  column: ChartColumn,
  line: ChartLine,
  pie: ChartPie,
  bar: ChartBar,
  area: ChartArea,
  xy: ChartScatter,
  radar: Radar,
  combo: ChartNoAxesCombined,
};

/** Previews are laid out at this size, then shrunk, so text sits as on a real chart. */
const LAYOUT = { width: 400, height: 260 };

type Tab = 'recommended' | 'all';

interface Props {
  workbook: Workbook;
  /** The chart to change, or for Insert the draft the selection makes (`draftChart`). */
  chart: Chart;
  /** Insert Chart: where the data is, so each type reads it afresh as Excel does. */
  source?: ChartSource;
  /** "Insert Chart" or "Change Chart Type". */
  mode?: 'insert' | 'change';
  theme?: ColorTheme;
  initialTab?: Tab;
  /** The type picked when the dialog opens, by its id, as a "More Column Charts..." menu item opens it. */
  initialKind?: string;
  /** The chart as picked: its type, which way its series run, a combo's series types. */
  onOk: (chart: Chart) => void;
  onCancel: () => void;
}

/** A chart drawn small and still, resolved against the workbook. */
function Preview({
  workbook,
  chart,
  theme,
  width,
}: {
  workbook: Workbook;
  chart: Chart;
  theme: ColorTheme;
  width: number;
}) {
  const data = useMemo(() => resolveChart(workbook, chart), [workbook, chart]);
  return (
    <ChartView
      chart={chart}
      data={data}
      width={LAYOUT.width}
      height={LAYOUT.height}
      theme={theme}
      scale={width / LAYOUT.width}
      preview
    />
  );
}

/**
 * Insert > Recommended Charts, and Chart Design > Change Chart Type: the
 * Recommended Charts tab lists the types that suit the data with a large
 * preview and Excel's description; All Charts lists every type by family,
 * each subtype previewed both ways round (series by columns or by rows),
 * with Combo's table of series types and axes. Double-clicking a preview
 * picks it.
 */
export function InsertChartDialog({
  workbook,
  chart,
  source,
  mode = 'insert',
  theme = OFFICE_THEME,
  initialTab = mode === 'insert' ? 'recommended' : 'all',
  initialKind,
  onOk,
  onCancel,
}: Props) {
  const recommended = useMemo(() => {
    const layout = chartLayout(workbook, chart, source);
    return recommendCharts(layout, resolveChart(workbook, chart));
  }, [workbook, chart, source]);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [kindId, setKindId] = useState(
    () =>
      initialKind ??
      (mode === 'change' ? kindOfChart(chart)?.id : undefined) ??
      recommended[0]?.id ??
      'clustered-column',
  );
  const [plotBy, setPlotBy] = useState<PlotBy | undefined>(undefined);
  // A combo whose series types or axes were set by hand in the table.
  const [custom, setCustom] = useState<Chart | null>(null);

  const kind = chartKind(kindId) ?? recommended[0] ?? CHART_KINDS[0];
  const choices = useMemo(
    () => (kind ? plotChoices(workbook, chart, kind, source) : []),
    [workbook, chart, kind, source],
  );
  const picked = useMemo(
    () => (kind ? chartAsKind(workbook, chart, kind, source, plotBy) : chart),
    [workbook, chart, kind, source, plotBy],
  );
  const result = custom ?? picked;

  const pick = (next: ChartKind, by?: PlotBy) => {
    setKindId(next.id);
    setPlotBy(by);
    setCustom(null);
  };
  const ok = () => onOk(result);

  return (
    <Dialog
      title={mode === 'insert' ? 'Insert Chart' : 'Change Chart Type'}
      tabs={[
        { id: 'recommended', label: 'Recommended Charts' },
        { id: 'all', label: 'All Charts' },
      ]}
      tab={tab}
      onTab={(id) => setTab(id as Tab)}
      onOk={ok}
      onCancel={onCancel}
      width={780}
    >
      {tab === 'recommended' ? (
        <div className={styles.split}>
          <div className={styles.thumbList} role="listbox" aria-label="Recommended Charts">
            {recommended.map((item) => (
              <button
                key={item.id}
                type="button"
                role="option"
                className={styles.thumb}
                aria-label={item.label}
                title={item.label}
                aria-selected={item.id === kind?.id}
                onClick={() => pick(item)}
                onDoubleClick={() => onOk(chartAsKind(workbook, chart, item, source))}
              >
                <Preview
                  workbook={workbook}
                  chart={chartAsKind(workbook, chart, item, source)}
                  theme={theme}
                  width={150}
                />
              </button>
            ))}
          </div>
          <div className={styles.detail}>
            <h3 className={styles.heading}>{kind?.label}</h3>
            <div className={styles.large} onDoubleClick={ok}>
              <Preview workbook={workbook} chart={result} theme={theme} width={480} />
            </div>
            {kind && <p className={styles.description}>{kindDescription(kind)}</p>}
          </div>
        </div>
      ) : (
        <AllCharts
          workbook={workbook}
          chart={chart}
          source={source}
          theme={theme}
          kind={kind}
          plotBy={plotBy ?? choices[0]}
          choices={choices}
          result={result}
          onPick={pick}
          onCustom={setCustom}
          onOk={onOk}
        />
      )}
    </Dialog>
  );
}

/** The All Charts tab: families down the side, subtypes across the top, previews below. */
function AllCharts({
  workbook,
  chart,
  source,
  theme,
  kind,
  plotBy,
  choices,
  result,
  onPick,
  onCustom,
  onOk,
}: {
  workbook: Workbook;
  chart: Chart;
  source?: ChartSource;
  theme: ColorTheme;
  kind: ChartKind | undefined;
  plotBy: PlotBy | undefined;
  choices: PlotBy[];
  result: Chart;
  onPick: (kind: ChartKind, plotBy?: PlotBy) => void;
  onCustom: (chart: Chart) => void;
  onOk: (chart: Chart) => void;
}) {
  const family = kind?.family ?? 'column';
  const kinds = CHART_KINDS.filter((k) => k.family === family);
  const previews: (PlotBy | undefined)[] = choices.length > 0 ? choices : [undefined];
  return (
    <div className={styles.split}>
      <div className={styles.families} role="listbox" aria-label="Chart types">
        {CHART_FAMILIES.map(({ id, label }) => {
          const Icon = FAMILY_ICONS[id];
          const first = CHART_KINDS.find((k) => k.family === id);
          return (
            <button
              key={id}
              type="button"
              role="option"
              className={styles.family}
              aria-selected={id === family}
              onClick={() => first && id !== family && onPick(first)}
            >
              <Icon size={18} aria-hidden />
              {label}
            </button>
          );
        })}
      </div>
      <div className={styles.detail}>
        <div className={styles.subtypes} role="listbox" aria-label="Subtypes">
          {kinds.map((item) => (
            <button
              key={item.id}
              type="button"
              role="option"
              className={styles.subtype}
              aria-label={item.label}
              title={item.label}
              aria-selected={item.id === kind?.id}
              onClick={() => onPick(item)}
              onDoubleClick={() => onOk(chartAsKind(workbook, chart, item, source))}
            >
              <Preview
                workbook={workbook}
                chart={chartAsKind(workbook, chart, item, source)}
                theme={theme}
                width={64}
              />
            </button>
          ))}
        </div>
        <h3 className={styles.heading}>{kind?.label}</h3>
        <div className={styles.previews}>
          {previews.map((by) => {
            const look =
              by === plotBy
                ? result
                : kind
                  ? chartAsKind(workbook, chart, kind, source, by)
                  : chart;
            return (
              <button
                key={by ?? 'only'}
                type="button"
                className={styles.preview}
                data-single={previews.length === 1 || undefined}
                aria-label={by ? `Series in ${by}` : (kind?.label ?? 'Preview')}
                aria-pressed={by === plotBy}
                onClick={() => kind && by !== plotBy && onPick(kind, by)}
                onDoubleClick={() => onOk(look)}
              >
                <Preview
                  workbook={workbook}
                  chart={look}
                  theme={theme}
                  width={previews.length === 1 ? 480 : 260}
                />
              </button>
            );
          })}
        </div>
        {kind?.combo && canCombine(result) && (
          <ComboTable workbook={workbook} chart={result} onChange={onCustom} />
        )}
      </div>
    </div>
  );
}

/** Combo's "Choose the chart type and axis for your data series" table. */
function ComboTable({
  workbook,
  chart,
  onChange,
}: {
  workbook: Workbook;
  chart: Chart;
  onChange: (chart: Chart) => void;
}) {
  const data = chart.series;
  return (
    <div className={styles.combo}>
      <p className={styles.comboTitle}>Choose the chart type and axis for your data series:</p>
      <table className={styles.comboTable}>
        <thead>
          <tr>
            <th>Series Name</th>
            <th>Chart Type</th>
            <th>Secondary Axis</th>
          </tr>
        </thead>
        <tbody>
          {data.map((series, index) => {
            const name = seriesName(workbook, series.name, index);
            return (
              <tr key={index}>
                <td>{name}</td>
                <td>
                  <select
                    aria-label={`Chart type for ${name}`}
                    value={series.type ?? chart.type}
                    onChange={(event) =>
                      onChange(setSeriesType(chart, index, event.target.value as ChartType))
                    }
                  >
                    {COMBO_SERIES_TYPES.map(([type, label]) => (
                      <option key={type} value={type}>
                        {label}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Secondary axis for ${name}`}
                    checked={Boolean(series.secondary)}
                    onChange={(event) =>
                      onChange(setSeriesSecondary(chart, index, event.target.checked))
                    }
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
