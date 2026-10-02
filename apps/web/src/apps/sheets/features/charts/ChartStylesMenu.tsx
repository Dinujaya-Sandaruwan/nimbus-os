import { useMemo, useState, type CSSProperties } from 'react';

import type { ColorTheme } from '@/components/office/color';
import { OFFICE_THEME } from '@/components/office/theme';

import type { Chart, ChartColorScheme } from '../../shared/model/charts';
import { CHART_STYLES } from './chartStyles';
import { ChartView } from './ChartView';
import { applyChartStyle, applyColorScheme, applyQuickLayout, quickLayoutsFor } from './editChart';
import { chartHex, COLOR_SCHEMES, seriesColor } from './palette';
import type { ResolvedChart } from './resolve';
import styles from './ChartMenus.module.css';

/** Thumbnails are the chart laid out at this size, then shrunk. */
const LAYOUT = { width: 400, height: 260 };

interface StyleProps {
  chart: Chart;
  data: ResolvedChart;
  theme?: ColorTheme;
  /** Thumbnail width in pixels. */
  thumbWidth?: number;
  columns?: number;
  onPick: (style: number) => void;
  onPreview?: (chart: Chart | null) => void;
}

/**
 * Chart Design > Chart Styles: the chart itself drawn in each style, as
 * Excel's gallery shows it, the current one outlined.
 */
export function ChartStyleGallery({
  chart,
  data,
  theme = OFFICE_THEME,
  thumbWidth = 72,
  columns = 4,
  onPick,
  onPreview,
}: StyleProps) {
  const styled = useMemo(
    () => CHART_STYLES.map((style) => ({ style, chart: applyChartStyle(chart, style.id) })),
    [chart],
  );
  const scale = thumbWidth / LAYOUT.width;
  return (
    <div
      className={styles.styleGrid}
      style={{ '--columns': columns } as CSSProperties}
      role="group"
      aria-label="Chart Styles"
    >
      {styled.map(({ style, chart: look }) => (
        <button
          key={style.id}
          type="button"
          className={styles.thumb}
          aria-label={style.name}
          title={style.name}
          aria-pressed={chart.style === style.id}
          onPointerEnter={() => onPreview?.(look)}
          onPointerLeave={() => onPreview?.(null)}
          onClick={() => {
            onPreview?.(null);
            onPick(style.id);
          }}
        >
          <ChartView
            chart={look}
            data={data}
            width={LAYOUT.width}
            height={LAYOUT.height}
            theme={theme}
            scale={scale}
            preview
          />
        </button>
      ))}
    </div>
  );
}

/** The colours a Change Colors row shows for a scheme. */
function schemeSwatches(id: ChartColorScheme, theme: ColorTheme): string[] {
  const scheme = COLOR_SCHEMES.find((s) => s.id === id);
  if (!scheme) return [];
  const count = scheme.monochrome ? 6 : scheme.colors.length;
  return Array.from({ length: count }, (_, i) => chartHex(seriesColor(id, i, count), theme));
}

/** Chart Design > Change Colors: Colorful and Monochromatic palettes. */
export function ColorSchemeList({
  chart,
  theme = OFFICE_THEME,
  onPick,
  onPreview,
}: {
  chart: Chart;
  theme?: ColorTheme;
  onPick: (colors: ChartColorScheme) => void;
  onPreview?: (chart: Chart | null) => void;
}) {
  const sections = [
    { title: 'Colorful', schemes: COLOR_SCHEMES.filter((s) => !s.monochrome) },
    { title: 'Monochromatic', schemes: COLOR_SCHEMES.filter((s) => s.monochrome) },
  ];
  return (
    <div className={styles.colorList} role="group" aria-label="Change Colors">
      {sections.map((section) => (
        <div key={section.title}>
          <div className={styles.colorHeading}>{section.title}</div>
          {section.schemes.map((scheme) => (
            <button
              key={scheme.id}
              type="button"
              className={styles.scheme}
              aria-label={scheme.label}
              title={scheme.label}
              aria-pressed={chart.colors === scheme.id}
              onPointerEnter={() => onPreview?.(applyColorScheme(chart, scheme.id))}
              onPointerLeave={() => onPreview?.(null)}
              onClick={() => {
                onPreview?.(null);
                onPick(scheme.id);
              }}
            >
              {schemeSwatches(scheme.id, theme).map((color, i) => (
                <span key={i} className={styles.swatch} style={{ background: color }} />
              ))}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * The brush fly-out beside a selected chart: Style and Color tabs, each
 * previewing on the chart as the pointer passes over it.
 */
export function ChartStylesMenu({
  chart,
  data,
  theme = OFFICE_THEME,
  onChange,
  onPreview,
}: {
  chart: Chart;
  data: ResolvedChart;
  theme?: ColorTheme;
  onChange: (chart: Chart) => void;
  onPreview?: (chart: Chart | null) => void;
}) {
  const [tab, setTab] = useState<'style' | 'color'>('style');
  return (
    <div className={styles.flyout} aria-label="Chart Styles">
      <div className={styles.tabs} role="tablist">
        {(['style', 'color'] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            className={styles.tab}
            aria-selected={tab === id}
            onClick={() => setTab(id)}
          >
            {id === 'style' ? 'Style' : 'Color'}
          </button>
        ))}
      </div>
      {tab === 'style' ? (
        <div className={styles.styleList}>
          <ChartStyleGallery
            chart={chart}
            data={data}
            theme={theme}
            thumbWidth={176}
            columns={1}
            onPick={(id) => onChange(applyChartStyle(chart, id))}
            onPreview={onPreview}
          />
        </div>
      ) : (
        <ColorSchemeList
          chart={chart}
          theme={theme}
          onPick={(colors) => onChange(applyColorScheme(chart, colors))}
          onPreview={onPreview}
        />
      )}
    </div>
  );
}

/**
 * Chart Design > Quick Layout: the chart drawn in each layout Excel offers
 * for its type, named "Layout 1" on, previewing as the pointer passes.
 */
export function QuickLayoutGallery({
  chart,
  data,
  theme = OFFICE_THEME,
  onPick,
  onPreview,
}: {
  chart: Chart;
  data: ResolvedChart;
  theme?: ColorTheme;
  onPick: (chart: Chart) => void;
  onPreview?: (chart: Chart | null) => void;
}) {
  const laid = useMemo(
    () => quickLayoutsFor(chart).map((quick) => ({ quick, chart: applyQuickLayout(chart, quick) })),
    [chart],
  );
  const thumbWidth = 64;
  return (
    <div
      className={styles.styleGrid}
      style={{ '--columns': 4 } as CSSProperties}
      role="group"
      aria-label="Quick Layout"
    >
      {laid.map(({ quick, chart: look }) => (
        <button
          key={quick.id}
          type="button"
          className={styles.thumb}
          aria-label={`Layout ${quick.id}`}
          title={`Layout ${quick.id}`}
          onPointerEnter={() => onPreview?.(look)}
          onPointerLeave={() => onPreview?.(null)}
          onClick={() => {
            onPreview?.(null);
            onPick(look);
          }}
        >
          <ChartView
            chart={look}
            data={data}
            width={LAYOUT.width}
            height={LAYOUT.height}
            theme={theme}
            scale={thumbWidth / LAYOUT.width}
            preview
          />
        </button>
      ))}
    </div>
  );
}
