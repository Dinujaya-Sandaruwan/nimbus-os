import { useId } from 'react';

import type { ColorTheme } from '@/components/office/color';
import { Check, ColorField, Field, Radio, Select } from '@/components/office/DialogFields';
import dialog from '@/components/office/Dialog.module.css';
import { SpinField } from '@/components/office/SpinField';

import {
  isPieType,
  isXYType,
  type Chart,
  type ChartFont,
  type DataLabels,
  type LegendPosition,
  type Trendline,
  type TrendlineType,
} from '../../shared/model/charts';
import { FormatCode } from './AxisOptions';
import { labelPositionsFor } from './elementOptions';
import { labelsOf, patchLabels, patchTitle, patchTrendline } from './formatPart';
import type { ChartPart } from './geometry';
import { count, POINTS } from './paneFields';
import { PaneSection } from './PaneSection';
import { CHART_TEXT } from './palette';
import { axisOf } from './selection';

/** Typed text that commits on leaving the box or Enter. */
function TextBox({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (text: string) => void;
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <input
        id={id}
        key={value}
        className={dialog.input}
        defaultValue={value}
        placeholder={placeholder}
        onBlur={(event) => {
          if (event.target.value !== value) onChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onChange(event.currentTarget.value);
        }}
      />
    </Field>
  );
}

const LEGEND_POSITIONS: readonly (readonly [LegendPosition, string])[] = [
  ['top', 'Top'],
  ['bottom', 'Bottom'],
  ['left', 'Left'],
  ['right', 'Right'],
  ['topRight', 'Top Right'],
];

/** Format Legend > Legend Options: where it sits, and whether it shares the plot's room. */
export function LegendOptions({
  chart,
  onChange,
}: {
  chart: Chart;
  onChange: (chart: Chart) => void;
}) {
  const name = useId();
  const legend = chart.legend;
  if (!legend) return null;
  return (
    <PaneSection title="Legend Options">
      <span className={dialog.fieldLabel}>Legend Position</span>
      {LEGEND_POSITIONS.map(([position, label]) => (
        <Radio
          key={position}
          label={label}
          name={name}
          checked={legend.position === position}
          onChange={() => onChange({ ...chart, legend: { ...legend, position } })}
        />
      ))}
      <Check
        label="Show the legend without overlapping the chart"
        checked={!legend.overlay}
        onChange={(on) => onChange({ ...chart, legend: { ...legend, overlay: !on || undefined } })}
      />
    </PaneSection>
  );
}

const SEPARATORS: readonly (readonly [string, string])[] = [
  [', ', ', (Comma)'],
  ['; ', '; (Semicolon)'],
  ['. ', '. (Period)'],
  ['\n', '(New Line)'],
  [' ', '(Space)'],
];

/** Format Data Labels > Label Options: what a label shows, its separator and position. */
export function LabelOptions({
  chart,
  series,
  onChange,
}: {
  chart: Chart;
  series: number;
  onChange: (chart: Chart) => void;
}) {
  const name = useId();
  const labels = labelsOf(chart, series);
  const set = (patch: Partial<DataLabels>) => onChange(patchLabels(chart, series, patch));
  const xy = isXYType(chart.type);
  const pie = isPieType(chart.type);
  const positions = labelPositionsFor(chart);
  const shows: [keyof DataLabels, string][] = [
    ['showSeriesName', 'Series Name'],
    ['showCategory', xy ? 'X Value' : 'Category Name'],
    ['showValue', xy ? 'Y Value' : 'Value'],
  ];
  if (pie) shows.push(['showPercent', 'Percentage']);
  if (chart.type === 'bubble') shows.push(['showBubbleSize', 'Bubble Size']);
  shows.push(['showLegendKey', 'Legend key']);
  return (
    <>
      <PaneSection title="Label Options">
        <span className={dialog.fieldLabel}>Label Contains</span>
        {shows.map(([key, label]) => (
          <Check
            key={key}
            label={label}
            checked={Boolean(labels[key])}
            onChange={(on) => set({ [key]: on || undefined })}
          />
        ))}
        <Select
          label="Separator"
          value={labels.separator ?? (pie ? '\n' : ', ')}
          options={SEPARATORS}
          onChange={(separator) => set({ separator })}
        />
        {positions.length > 1 && (
          <>
            <span className={dialog.fieldLabel}>Label Position</span>
            {positions.map(([position, label]) => (
              <Radio
                key={position}
                label={label}
                name={name}
                checked={(labels.position ?? positions[0]?.[0]) === position}
                onChange={() => set({ position: position })}
              />
            ))}
          </>
        )}
      </PaneSection>
      <PaneSection title="Number" defaultOpen={false}>
        <FormatCode
          value={labels.numberFormat}
          onChange={(numberFormat) => set({ numberFormat })}
        />
      </PaneSection>
    </>
  );
}

/** Format Chart Title or Axis Title: its text, and for the chart's title whether it overlays. */
export function TitleOptions({
  chart,
  part,
  automatic,
  onChange,
}: {
  chart: Chart;
  part: ChartPart;
  /** The title Excel would show, as the box's placeholder. */
  automatic: string;
  onChange: (chart: Chart) => void;
}) {
  const title =
    part.kind === 'title'
      ? chart.title
      : part.kind === 'axisTitle'
        ? axisOf(chart, part.axis)?.title
        : undefined;
  return (
    <PaneSection title="Title Options">
      <TextBox
        label="Title text"
        value={title?.text ?? ''}
        placeholder={automatic}
        onChange={(text) => {
          onChange(patchTitle(chart, part, { ref: undefined, text: text || undefined }));
        }}
      />
      {part.kind === 'title' && (
        <Check
          label="Show the title without overlapping the chart"
          checked={!title?.overlay}
          onChange={(on) => onChange(patchTitle(chart, part, { overlay: !on || undefined }))}
        />
      )}
    </PaneSection>
  );
}

const TREND_TYPES: readonly (readonly [TrendlineType, string])[] = [
  ['exponential', 'Exponential'],
  ['linear', 'Linear'],
  ['logarithmic', 'Logarithmic'],
  ['polynomial', 'Polynomial'],
  ['power', 'Power'],
  ['movingAverage', 'Moving Average'],
];

/** Format Trendline > Trendline Options: the fit, its name, forecast, intercept and labels. */
export function TrendlineOptions({
  chart,
  series,
  index,
  onChange,
}: {
  chart: Chart;
  series: number;
  index: number;
  onChange: (chart: Chart) => void;
}) {
  const name = useId();
  const trend = chart.series[series]?.trendlines?.[index];
  if (!trend) return null;
  const set = (patch: Partial<Trendline>) => onChange(patchTrendline(chart, series, index, patch));
  const fits = trend.type !== 'movingAverage';
  const intercepts =
    trend.type === 'linear' || trend.type === 'exponential' || trend.type === 'polynomial';
  return (
    <PaneSection title="Trendline Options">
      {TREND_TYPES.map(([type, label]) => (
        <Radio
          key={type}
          label={label}
          name={`${name}-type`}
          checked={trend.type === type}
          onChange={() =>
            set({
              type,
              order: type === 'polynomial' ? (trend.order ?? 2) : undefined,
              period: type === 'movingAverage' ? (trend.period ?? 2) : undefined,
            })
          }
        />
      ))}
      {trend.type === 'polynomial' && (
        <SpinField
          label="Order"
          value={trend.order ?? 2}
          {...count(2, 6)}
          onChange={(order) => set({ order })}
        />
      )}
      {trend.type === 'movingAverage' && (
        <SpinField
          label="Period"
          value={trend.period ?? 2}
          {...count(2, 255)}
          onChange={(period) => set({ period })}
        />
      )}
      <TextBox
        label="Trendline Name (blank is Automatic)"
        value={trend.name ?? ''}
        onChange={(text) => set({ name: text || undefined })}
      />
      {fits && (
        <>
          <span className={dialog.fieldLabel}>Forecast</span>
          <SpinField
            label="Forward"
            value={trend.forward ?? 0}
            {...count(0, 1e6)}
            onChange={(forward) => set({ forward: forward || undefined })}
          />
          <SpinField
            label="Backward"
            value={trend.backward ?? 0}
            {...count(0, 1e6)}
            onChange={(backward) => set({ backward: backward || undefined })}
          />
          {intercepts && (
            <>
              <Check
                label="Set Intercept"
                checked={trend.intercept !== undefined}
                onChange={(on) =>
                  set({ intercept: on ? (trend.type === 'exponential' ? 1 : 0) : undefined })
                }
              />
              {trend.intercept !== undefined && (
                <SpinField
                  label="Intercept"
                  value={trend.intercept}
                  {...count(-1e9, 1e9)}
                  onChange={(intercept) => set({ intercept })}
                />
              )}
            </>
          )}
          <Check
            label="Display Equation on chart"
            checked={Boolean(trend.displayEquation)}
            onChange={(on) => set({ displayEquation: on || undefined })}
          />
          <Check
            label="Display R-squared value on chart"
            checked={Boolean(trend.displayRSquared)}
            onChange={(on) => set({ displayRSquared: on || undefined })}
          />
        </>
      )}
    </PaneSection>
  );
}

/** Text Options: size, bold, italic and colour of a part's text. */
export function TextOptions({
  font,
  theme,
  onChange,
}: {
  font: ChartFont | undefined;
  theme: ColorTheme;
  onChange: (patch: ChartFont) => void;
}) {
  return (
    <PaneSection title="Text">
      <SpinField
        label="Size"
        value={font?.size ?? 9}
        {...POINTS}
        min={1}
        max={409}
        step={0.5}
        onChange={(size) => onChange({ size })}
      />
      <Check label="Bold" checked={Boolean(font?.bold)} onChange={(bold) => onChange({ bold })} />
      <Check
        label="Italic"
        checked={Boolean(font?.italic)}
        onChange={(italic) => onChange({ italic })}
      />
      <ColorField
        label="Text color"
        value={font?.color ?? CHART_TEXT}
        theme={theme}
        none={{ label: 'Automatic', value: CHART_TEXT }}
        onChange={(color) => onChange({ color })}
      />
    </PaneSection>
  );
}
