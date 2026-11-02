import { useId } from 'react';

import type { ColorTheme } from '@/components/office/color';
import { Check, ColorField, Radio, Select } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';

import {
  isPieType,
  isXYType,
  seriesType,
  type Chart,
  type ChartMarker,
  type MarkerSymbol,
} from '../../shared/model/charts';
import { chartStyle } from './chartStyles';
import { patchSeries } from './formatPart';
import { setSeriesSecondary } from './insertChart';
import { count, DEGREES, percent } from './paneFields';
import { PaneSection } from './PaneSection';

const SYMBOLS: readonly (readonly [MarkerSymbol, string])[] = [
  ['square', 'Square'],
  ['diamond', 'Diamond'],
  ['triangle', 'Triangle'],
  ['x', 'X'],
  ['star', 'Star'],
  ['circle', 'Circle'],
  ['plus', 'Plus'],
  ['dash', 'Dash'],
  ['dot', 'Dot'],
];

interface Props {
  chart: Chart;
  series: number;
  /** A single point (a pie slice) rather than the whole series. */
  point?: number;
  theme: ColorTheme;
  autoColor: string;
  onChange: (chart: Chart) => void;
}

/**
 * Format Data Series > Series Options, by type: the axis it plots on, gap
 * width and overlap for bars, smoothing and markers for lines, first slice
 * angle, explosion and hole size for pies, bubble scale for bubbles.
 */
export function SeriesOptions({ chart, series, point, theme, autoColor, onChange }: Props) {
  const name = useId();
  const spec = chart.series[series];
  if (!spec) return null;
  const type = seriesType(chart, spec);
  const pie = isPieType(type);
  const bars = type === 'column' || type === 'bar';
  const lined = type === 'line' || type === 'scatter' || type === 'radar';
  const canSecondary = !pie && !isXYType(type) && type !== 'radar';
  const pointSpec = point === undefined ? undefined : spec.points?.find((p) => p.index === point);

  const setExplosion = (explosion: number) => {
    if (point === undefined) {
      onChange(patchSeries(chart, series, { explosion }));
      return;
    }
    const points = (spec.points ?? []).filter((p) => p.index !== point);
    points.push({ ...(pointSpec ?? { format: {} }), index: point, explosion });
    points.sort((a, b) => a.index - b.index);
    onChange(patchSeries(chart, series, { points }));
  };

  return (
    <>
      <PaneSection title="Series Options">
        {canSecondary && (
          <>
            <span>Plot Series On</span>
            <Radio
              label="Primary Axis"
              name={`${name}-axis`}
              checked={!spec.secondary}
              onChange={() => onChange(setSeriesSecondary(chart, series, false))}
            />
            <Radio
              label="Secondary Axis"
              name={`${name}-axis`}
              checked={Boolean(spec.secondary)}
              onChange={() => onChange(setSeriesSecondary(chart, series, true))}
            />
          </>
        )}
        {bars && (
          <>
            <SpinField
              label="Series Overlap"
              value={chart.grouping === 'clustered' ? (chart.overlap ?? 0) : 100}
              {...percent(-100, 100)}
              disabled={chart.grouping !== 'clustered'}
              onChange={(overlap) => onChange({ ...chart, overlap })}
            />
            <SpinField
              label="Gap Width"
              value={chart.gapWidth ?? chartStyle(chart.style).gapWidth ?? 150}
              {...percent(0, 500)}
              onChange={(gapWidth) => onChange({ ...chart, gapWidth })}
            />
            <Check
              label="Invert if negative"
              checked={Boolean(spec.invertIfNegative)}
              onChange={(on) =>
                onChange(patchSeries(chart, series, { invertIfNegative: on || undefined }))
              }
            />
          </>
        )}
        {pie && (
          <>
            <SpinField
              label="Angle of first slice"
              value={chart.firstSliceAngle ?? 0}
              {...DEGREES}
              onChange={(firstSliceAngle) => onChange({ ...chart, firstSliceAngle })}
            />
            <SpinField
              label={point === undefined ? 'Pie Explosion' : 'Point Explosion'}
              value={(point === undefined ? spec.explosion : pointSpec?.explosion) ?? 0}
              {...percent(0, 400)}
              onChange={setExplosion}
            />
            {type === 'doughnut' && (
              <SpinField
                label="Doughnut Hole Size"
                value={chart.holeSize ?? 75}
                {...percent(10, 90)}
                onChange={(holeSize) => onChange({ ...chart, holeSize })}
              />
            )}
          </>
        )}
        {type === 'bubble' && (
          <SpinField
            label="Scale bubble size to"
            value={chart.bubbleScale ?? 100}
            {...percent(0, 300)}
            onChange={(bubbleScale) => onChange({ ...chart, bubbleScale })}
          />
        )}
        {(type === 'line' || type === 'scatter') && (
          <Check
            label="Smoothed line"
            checked={Boolean(spec.smooth)}
            onChange={(on) => onChange(patchSeries(chart, series, { smooth: on || undefined }))}
          />
        )}
        {(pie || chart.series.length === 1) && (
          <Check
            label="Vary colors by point"
            checked={chart.varyColors ?? pie}
            onChange={(varyColors) => onChange({ ...chart, varyColors })}
          />
        )}
      </PaneSection>
      {lined && (
        <MarkerOptions
          marker={spec.marker}
          theme={theme}
          autoColor={autoColor}
          onChange={(marker) => onChange(patchSeries(chart, series, { marker }))}
        />
      )}
    </>
  );
}

/** Fill & Line > Marker: Automatic, None or a built-in symbol, its size and fill. */
function MarkerOptions({
  marker,
  theme,
  autoColor,
  onChange,
}: {
  marker: ChartMarker | undefined;
  theme: ColorTheme;
  autoColor: string;
  onChange: (marker: ChartMarker | undefined) => void;
}) {
  const name = useId();
  const symbol = marker?.symbol ?? 'auto';
  const builtIn = symbol !== 'auto' && symbol !== 'none';
  const fill = marker?.fill;
  return (
    <PaneSection title="Marker Options" defaultOpen={false}>
      <Radio
        label="Automatic"
        name={`${name}-marker`}
        checked={symbol === 'auto'}
        onChange={() => onChange(undefined)}
      />
      <Radio
        label="None"
        name={`${name}-marker`}
        checked={symbol === 'none'}
        onChange={() => onChange({ symbol: 'none' })}
      />
      <Radio
        label="Built-in"
        name={`${name}-marker`}
        checked={builtIn}
        onChange={() => onChange({ ...marker, symbol: 'circle', size: marker?.size ?? 5 })}
      />
      {builtIn && (
        <>
          <Select
            label="Type"
            value={symbol}
            options={SYMBOLS}
            onChange={(next) => onChange({ ...marker, symbol: next as MarkerSymbol })}
          />
          <SpinField
            label="Size"
            value={marker?.size ?? 5}
            {...count(2, 72)}
            onChange={(size) => onChange({ ...marker, symbol, size })}
          />
          <ColorField
            label="Marker fill"
            value={fill?.type === 'solid' ? fill.color : autoColor}
            theme={theme}
            none={{ label: 'No fill', value: 'none' }}
            onChange={(color) =>
              onChange({
                ...marker,
                symbol,
                fill: color === 'none' ? { type: 'none' } : { type: 'solid', color },
              })
            }
          />
        </>
      )}
    </PaneSection>
  );
}
