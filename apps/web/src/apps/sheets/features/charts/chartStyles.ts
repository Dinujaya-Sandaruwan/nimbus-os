import type { LabelPosition, LegendPosition } from '../../shared/model/charts';
import { AXIS_LINE, CHART_BACKGROUND, CHART_TEXT, GRIDLINE, LABEL_TEXT } from './palette';

/**
 * Chart Design > Chart Styles: the looks Excel 2013 and later offer, each
 * a background, how series are filled and outlined, and which elements show.
 * A chart keeps only the style's number; drawing reads the rest from here,
 * and applying a style resets the elements it sets (as Excel does).
 */
export interface ChartStyleSpec {
  id: number;
  name: string;
  /** Chart area fill, and the text and lines drawn over it. */
  background: string;
  plotArea?: string;
  text: string;
  labelText: string;
  gridline: string;
  axisLine: string;
  /** Series: fill transparency (0 to 1), an outline round each shape ("series" is the series colour itself), line width (pt). */
  transparency?: number;
  outline?: string;
  outlineWidth?: number;
  lineWidth: number;
  /** The elements the style turns on or off. */
  gridlines: boolean;
  valueAxis: boolean;
  legend: LegendPosition | null;
  dataLabels?: LabelPosition;
  /** Columns and bars set wider apart (Excel's gap width), or undefined for the type's default. */
  gapWidth?: number;
  /** Lines with no markers. */
  markers: boolean;
}

const LIGHT = {
  background: CHART_BACKGROUND,
  text: CHART_TEXT,
  labelText: LABEL_TEXT,
  gridline: GRIDLINE,
  axisLine: AXIS_LINE,
  lineWidth: 2.25,
  gridlines: true,
  valueAxis: true,
  legend: 'bottom' as const,
  markers: false,
};

const DARK = {
  ...LIGHT,
  background: 'text1+25',
  text: 'background1-15',
  labelText: 'background1',
  gridline: 'background1-65',
  axisLine: 'background1-50',
};

const STYLE_1: ChartStyleSpec = { ...LIGHT, id: 1, name: 'Style 1' };

/** The styles, in the gallery's order. */
export const CHART_STYLES: readonly ChartStyleSpec[] = [
  STYLE_1,
  {
    ...LIGHT,
    id: 2,
    name: 'Style 2',
    gridlines: false,
    valueAxis: false,
    dataLabels: 'outsideEnd',
    gapWidth: 100,
  },
  { ...LIGHT, id: 3, name: 'Style 3', transparency: 0.3, outline: 'series', outlineWidth: 1 },
  { ...LIGHT, id: 4, name: 'Style 4', legend: 'right', gridlines: false, gapWidth: 100 },
  {
    ...LIGHT,
    id: 5,
    name: 'Style 5',
    background: 'background1-5',
    gridline: 'background1',
    outline: 'background1',
    outlineWidth: 0.75,
  },
  {
    ...LIGHT,
    id: 6,
    name: 'Style 6',
    outline: 'background1',
    outlineWidth: 1.5,
    legend: 'top',
    markers: true,
  },
  { ...DARK, id: 7, name: 'Style 7' },
  {
    ...DARK,
    id: 8,
    name: 'Style 8',
    background: 'text2',
    plotArea: 'text2-25',
    gridline: 'text2+25',
    gridlines: false,
    dataLabels: 'insideEnd',
    gapWidth: 60,
  },
];

/** The style with id `id`; Style 1 for an id Sheets doesn't draw. */
export function chartStyle(id: number): ChartStyleSpec {
  return CHART_STYLES.find((style) => style.id === id) ?? STYLE_1;
}
