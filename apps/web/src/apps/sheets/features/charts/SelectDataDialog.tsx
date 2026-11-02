import { ArrowDown, ArrowUp, Pencil, Plus, X } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';

import { Dialog } from '@/components/office/Dialog';
import dialog from '@/components/office/Dialog.module.css';

import { isXYType, type Chart, type ChartSeries } from '../../shared/model/charts';
import type { Workbook } from '../../shared/model/workbook';
import { canSwitchRowColumn, switchRowColumn } from './editChart';
import { resolveChart, seriesName } from './resolve';
import {
  addSeries,
  applyDataRange,
  dataRangeText,
  moveSeries,
  removeSeries,
  replaceSeries,
  setCategories,
} from './selectData';
import { AxisLabelsDialog, EditSeriesDialog, HiddenCellsDialog, RefField } from './SeriesDialogs';
import styles from './SelectDataDialog.module.css';

interface Props {
  workbook: Workbook;
  chart: Chart;
  /** The chart's sheet, which references typed without one are read on. */
  sheet: string;
  onOk: (chart: Chart) => void;
  onCancel: () => void;
}

type Sub = { kind: 'series'; index?: number } | { kind: 'labels' } | { kind: 'hidden' };

/**
 * Chart Design > Select Data: the chart data range, Switch Row/Column,
 * the Legend Entries (Series) list with Add, Edit, Remove and Move Up and
 * Down, the Horizontal (Category) Axis Labels, and Hidden and Empty Cells.
 * Edits show on the working copy and reach the chart on OK.
 */
export function SelectDataDialog({ workbook, chart, sheet, onOk, onCancel }: Props) {
  const [work, setWork] = useState(chart);
  const [range, setRange] = useState(() => dataRangeText(chart));
  const [badRange, setBadRange] = useState(false);
  const [selected, setSelected] = useState(0);
  const [sub, setSub] = useState<Sub | null>(null);
  const data = useMemo(() => resolveChart(workbook, work), [workbook, work]);
  const xy = isXYType(work.type);
  const current: ChartSeries | undefined = work.series[selected];

  const update = (next: Chart) => {
    setWork(next);
    setRange(dataRangeText(next));
    setBadRange(false);
  };

  const commitRange = () => {
    if (range.trim() === dataRangeText(work)) return true;
    const next = range.trim() ? applyDataRange(workbook, work, range, sheet) : undefined;
    if (!next) {
      setBadRange(true);
      return false;
    }
    update(next);
    return true;
  };

  const ok = () => {
    if (range.trim() === dataRangeText(work)) {
      onOk(work);
      return;
    }
    const next = applyDataRange(workbook, work, range, sheet);
    if (next) onOk(next);
    else setBadRange(true);
  };

  const tool = (
    label: string,
    icon: ReactNode,
    onClick: () => void,
    disabled = false,
    name = label,
  ) => (
    <button
      type="button"
      className={styles.tool}
      onClick={onClick}
      disabled={disabled}
      aria-label={name}
      title={name}
    >
      {icon}
      <span>{label}</span>
    </button>
  );

  return (
    <>
      <Dialog title="Select Data Source" onOk={ok} onCancel={onCancel} width={620}>
        <div
          onBlur={commitRange}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !commitRange()) event.stopPropagation();
          }}
        >
          <RefField
            label="Chart data range:"
            value={range}
            onChange={setRange}
            invalid={badRange}
          />
        </div>
        {!range && work.series.length > 0 && (
          <p className={styles.note}>
            The data range is too complex to be displayed. If a new range is selected, it will
            replace all of the series in the Series panel.
          </p>
        )}
        <div className={styles.switchRow}>
          <button
            type="button"
            className={dialog.button}
            disabled={!canSwitchRowColumn(workbook, work)}
            onClick={() => update(switchRowColumn(workbook, work))}
          >
            Switch Row/Column
          </button>
        </div>
        <div className={styles.panes}>
          <section className={styles.pane} aria-label="Legend Entries (Series)">
            <h4 className={styles.paneTitle}>Legend Entries (Series)</h4>
            <div className={styles.tools}>
              {tool('Add', <Plus size={13} />, () => setSub({ kind: 'series' }))}
              {tool(
                'Edit',
                <Pencil size={12} />,
                () => setSub({ kind: 'series', index: selected }),
                !current,
                'Edit Series',
              )}
              {tool(
                'Remove',
                <X size={13} />,
                () => {
                  update(removeSeries(work, selected));
                  setSelected(Math.max(0, Math.min(selected, work.series.length - 2)));
                },
                !current,
              )}
              {tool(
                'Move Up',
                <ArrowUp size={13} />,
                () => {
                  update(moveSeries(work, selected, -1));
                  setSelected(selected - 1);
                },
                selected <= 0,
              )}
              {tool(
                'Move Down',
                <ArrowDown size={13} />,
                () => {
                  update(moveSeries(work, selected, 1));
                  setSelected(selected + 1);
                },
                selected >= work.series.length - 1,
              )}
            </div>
            <div className={styles.list} role="listbox" aria-label="Series">
              {work.series.map((series, index) => (
                <div
                  key={index}
                  role="option"
                  tabIndex={-1}
                  className={styles.item}
                  aria-selected={index === selected}
                  onClick={() => setSelected(index)}
                  onDoubleClick={() => setSub({ kind: 'series', index })}
                >
                  {seriesName(workbook, series.name, index)}
                </div>
              ))}
            </div>
          </section>
          <section
            className={styles.pane}
            aria-label="Horizontal (Category) Axis Labels"
            data-disabled={xy || undefined}
          >
            <h4 className={styles.paneTitle}>Horizontal (Category) Axis Labels</h4>
            <div className={styles.tools}>
              {tool(
                'Edit',
                <Pencil size={12} />,
                () => setSub({ kind: 'labels' }),
                xy,
                'Edit Axis Labels',
              )}
            </div>
            <div className={styles.list} role="listbox" aria-label="Category labels">
              {!xy &&
                data.categories.map((label, index) => (
                  <div key={index} role="option" aria-selected={false} className={styles.item}>
                    {label}
                  </div>
                ))}
            </div>
          </section>
        </div>
        <div className={styles.footer}>
          <button
            type="button"
            className={dialog.button}
            onClick={() => setSub({ kind: 'hidden' })}
          >
            Hidden and Empty Cells
          </button>
        </div>
      </Dialog>
      {sub?.kind === 'series' && (
        <EditSeriesDialog
          workbook={workbook}
          sheet={sheet}
          type={(sub.index !== undefined && work.series[sub.index]?.type) || work.type}
          series={sub.index === undefined ? undefined : work.series[sub.index]}
          onOk={(series) => {
            if (sub.index === undefined) {
              update(addSeries(work, series));
              setSelected(work.series.length);
            } else update(replaceSeries(work, sub.index, series));
            setSub(null);
          }}
          onCancel={() => setSub(null)}
        />
      )}
      {sub?.kind === 'labels' && (
        <AxisLabelsDialog
          workbook={workbook}
          sheet={sheet}
          categories={work.series[0]?.categories}
          onOk={(categories) => {
            update(setCategories(work, categories));
            setSub(null);
          }}
          onCancel={() => setSub(null)}
        />
      )}
      {sub?.kind === 'hidden' && (
        <HiddenCellsDialog
          emptyCells={work.emptyCells}
          plotVisibleOnly={work.plotVisibleOnly}
          lineChart={work.type === 'line' || work.type === 'radar' || isXYType(work.type)}
          onOk={(settings) => {
            update({ ...work, ...settings });
            setSub(null);
          }}
          onCancel={() => setSub(null)}
        />
      )}
    </>
  );
}
