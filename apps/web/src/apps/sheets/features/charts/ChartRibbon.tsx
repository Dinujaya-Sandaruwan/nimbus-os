import {
  ArrowLeftRight,
  ChartColumnBig,
  ChartNoAxesCombined,
  LayoutDashboard,
  Move,
  MoveHorizontal,
  MoveVertical,
  PaintBucket,
  Palette,
  PenLine,
  RotateCcw,
  SquareDashedMousePointer,
  SwatchBook,
  Table,
} from 'lucide-react';
import { useMemo } from 'react';

import type { ColorTheme } from '@/components/office/color';
import { ColorIcon, ColorPalette } from '@/components/office/ColorPalette';
import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonSpin } from '@/components/office/RibbonFields';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';
import { OFFICE_THEME } from '@/components/office/theme';
import type { MenuEntry } from '@/shell/menu/types';

import type { Chart, ChartLine } from '../../shared/model/charts';
import { ChartElementsMenu } from './ChartElementsMenu';
import { ChartStyleGallery, ColorSchemeList, QuickLayoutGallery } from './ChartStylesMenu';
import type { ChartElement } from './editChart';
import { applyChartStyle, applyColorScheme } from './editChart';
import { partShape, setPartShape, shapeKind } from './formatPart';
import type { ChartPart } from './geometry';
import { chartHex } from './palette';
import type { ResolvedChart } from './resolve';
import { chartElements, samePart } from './selection';
import styles from './ChartMenus.module.css';

const LINE_WEIGHTS = [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6];
const PX_PER_INCH = 96;
const MIN_SIDE = 24;

interface DesignProps {
  chart: Chart;
  data: ResolvedChart;
  theme?: ColorTheme;
  onChange: (chart: Chart) => void;
  /** Shows the chart as a choice would leave it while hovered; null puts it back. */
  onPreview?: (chart: Chart | null) => void;
  /** Whether Switch Row/Column can apply (editChart's canSwitchRowColumn). */
  canSwitch: boolean;
  onSwitchRowColumn: () => void;
  onSelectData: () => void;
  onChangeType: () => void;
  onMoveChart?: () => void;
  /** Add Chart Element > More Options...: the Format pane at that element. */
  onMoreOptions?: (element: ChartElement) => void;
}

/**
 * The Chart Design tab's groups, shown while a chart is selected: Chart
 * Layouts, Chart Styles, Data, Type and Location, as Excel lays them out.
 */
export function ChartDesignGroups({
  chart,
  data,
  theme = OFFICE_THEME,
  onChange,
  onPreview,
  canSwitch,
  onSwitchRowColumn,
  onSelectData,
  onChangeType,
  onMoveChart,
  onMoreOptions,
}: DesignProps) {
  return (
    <>
      <RibbonGroup label="Chart Layouts">
        <RibbonButton
          label="Add Chart Element"
          size="large"
          icon={<ChartColumnBig size={26} />}
          tip="Add elements such as titles, legends, gridlines and data labels to the chart."
          panel={(close) => (
            <ChartElementsMenu
              chart={chart}
              onChange={onChange}
              onPreview={onPreview}
              onMoreOptions={
                onMoreOptions &&
                ((element) => {
                  close();
                  onMoreOptions(element);
                })
              }
            />
          )}
        />
        <RibbonButton
          label="Quick Layout"
          size="large"
          icon={<LayoutDashboard size={26} />}
          tip="Change the overall layout of the chart."
          panel={(close) => (
            <QuickLayoutGallery
              chart={chart}
              data={data}
              theme={theme}
              onPreview={onPreview}
              onPick={(next) => {
                close();
                onChange(next);
              }}
            />
          )}
        />
      </RibbonGroup>
      <RibbonGroup label="Chart Styles">
        <RibbonButton
          label="Change Colors"
          size="large"
          icon={<Palette size={26} />}
          tip="Choose a different set of colors for the chart."
          panel={(close) => (
            <ColorSchemeList
              chart={chart}
              theme={theme}
              onPreview={onPreview}
              onPick={(colors) => {
                close();
                onChange(applyColorScheme(chart, colors));
              }}
            />
          )}
        />
        <RibbonButton
          label="Chart Styles"
          size="large"
          icon={<SwatchBook size={26} />}
          tip="Change the overall visual style of the chart."
          panel={(close) => (
            <ChartStyleGallery
              chart={chart}
              data={data}
              theme={theme}
              thumbWidth={88}
              onPreview={onPreview}
              onPick={(id) => {
                close();
                onChange(applyChartStyle(chart, id));
              }}
            />
          )}
        />
      </RibbonGroup>
      <RibbonGroup label="Data">
        <RibbonButton
          label="Switch Row/Column"
          size="large"
          icon={<ArrowLeftRight size={26} />}
          tip="Swap the data over the axis: rows become series, or columns do."
          disabled={!canSwitch}
          onClick={onSwitchRowColumn}
        />
        <RibbonButton
          label="Select Data"
          size="large"
          icon={<Table size={26} />}
          tip="Change the data range included in the chart."
          onClick={onSelectData}
        />
      </RibbonGroup>
      <RibbonGroup label="Type">
        <RibbonButton
          label="Change Chart Type"
          size="large"
          icon={<ChartNoAxesCombined size={26} />}
          tip="Change to a different type of chart."
          onClick={onChangeType}
        />
      </RibbonGroup>
      {onMoveChart && (
        <RibbonGroup label="Location">
          <RibbonButton
            label="Move Chart"
            size="large"
            icon={<Move size={26} />}
            tip="Move this chart to another sheet in the workbook."
            onClick={onMoveChart}
          />
        </RibbonGroup>
      )}
    </>
  );
}

interface FormatProps {
  chart: Chart;
  data: ResolvedChart;
  /** The selected part; the chart area when none is. */
  part: ChartPart | null;
  theme?: ColorTheme;
  onChange: (chart: Chart) => void;
  onPartChange: (part: ChartPart) => void;
  /** Format Selection: opens the Format pane at the part. */
  onFormatSelection: (part: ChartPart) => void;
  /** The chart's frame in pixels; Size edits it. */
  size: { width: number; height: number };
  onSize: (size: { width: number; height: number }) => void;
}

const inches = {
  format: (px: number) => `${(Math.round((px / PX_PER_INCH) * 100) / 100).toString()}"`,
  parse: (text: string) => {
    const value = Number.parseFloat(text.replace(/[^\d.]/g, ''));
    return Number.isFinite(value) ? value * PX_PER_INCH : null;
  },
  step: PX_PER_INCH / 10,
  min: MIN_SIDE,
  max: 22 * PX_PER_INCH,
};

/**
 * The Format tab's groups for a chart: Current Selection (pick a part,
 * Format Selection, Reset to Match Style), Shape Styles (fill, outline,
 * weight) and Size.
 */
export function ChartFormatGroups({
  chart,
  data,
  part: chosen,
  theme = OFFICE_THEME,
  onChange,
  onPartChange,
  onFormatSelection,
  size,
  onSize,
}: FormatProps) {
  const part: ChartPart = chosen ?? { kind: 'chartArea' };
  const elements = useMemo(() => chartElements(chart, data), [chart, data]);
  const at = elements.findIndex((e) => samePart(e.part, part));
  const kind = shapeKind(chart, part);
  const shape = partShape(chart, part);
  const fill = shape.fill?.type === 'solid' ? shape.fill.color : null;
  const line = shape.line;
  const setLine = (patch: ChartLine) =>
    onChange(setPartShape(chart, part, { ...shape, line: { ...line, ...patch, none: undefined } }));
  const weights = (): MenuEntry[] =>
    LINE_WEIGHTS.map((width) => ({
      label: `${width.toString()} pt`,
      checked: line?.width === width,
      disabled: kind === 'none',
      onSelect: () => setLine({ width }),
    }));

  return (
    <>
      <RibbonGroup label="Current Selection">
        <Rows>
          <Row>
            <select
              className={styles.selectionBox}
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
          </Row>
          <Row>
            <RibbonButton
              label="Format Selection"
              showLabel
              icon={<SquareDashedMousePointer size={16} />}
              onClick={() => onFormatSelection(part)}
            />
          </Row>
          <Row>
            <RibbonButton
              label="Reset to Match Style"
              showLabel
              icon={<RotateCcw size={16} />}
              disabled={kind === 'none' || (!shape.fill && !shape.line)}
              onClick={() => onChange(setPartShape(chart, part, {}))}
            />
          </Row>
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Shape Styles">
        <Rows>
          <RibbonButton
            label="Shape Fill"
            showLabel
            disabled={kind !== 'shape'}
            icon={
              <ColorIcon
                icon={<PaintBucket size={16} />}
                color={fill ? chartHex(fill, theme) : 'transparent'}
              />
            }
            panel={(close) => (
              <ColorPalette
                theme={theme}
                value={fill ?? undefined}
                none={{ label: 'No Fill', value: 'none' }}
                onPick={(color) => {
                  close();
                  onChange(
                    setPartShape(chart, part, {
                      ...shape,
                      fill: color === 'none' ? { type: 'none' } : { type: 'solid', color },
                    }),
                  );
                }}
              />
            )}
          />
          <RibbonButton
            label="Shape Outline"
            showLabel
            disabled={kind === 'none'}
            icon={
              <ColorIcon
                icon={<PenLine size={16} />}
                color={line?.color ? chartHex(line.color, theme) : 'transparent'}
              />
            }
            panel={(close) => (
              <ColorPalette
                theme={theme}
                value={line?.color}
                none={{ label: 'No Outline', value: 'none' }}
                onPick={(color) => {
                  close();
                  if (color === 'none')
                    onChange(setPartShape(chart, part, { ...shape, line: { none: true } }));
                  else setLine({ color });
                }}
              />
            )}
          />
          <RibbonButton label="Weight" showLabel disabled={kind === 'none'} menu={weights} />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Size">
        <Rows>
          <RibbonSpin
            label="Shape Height"
            icon={<MoveVertical size={14} />}
            value={size.height}
            {...inches}
            onChange={(height) => onSize({ ...size, height: Math.round(height) })}
          />
          <RibbonSpin
            label="Shape Width"
            icon={<MoveHorizontal size={14} />}
            value={size.width}
            {...inches}
            onChange={(width) => onSize({ ...size, width: Math.round(width) })}
          />
        </Rows>
      </RibbonGroup>
    </>
  );
}
