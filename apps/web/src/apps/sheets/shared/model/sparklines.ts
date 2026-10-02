import type { CellRef } from './address';
import type { Color } from './styles';

/**
 * Sparklines: tiny charts drawn in a cell's background (Insert >
 * Sparklines), as Excel 2010 added them. Sparklines made together form a
 * group that shares type, colours and axis settings; Sparkline > Group and
 * Ungroup change that. Colours are model colours, as the file keeps them.
 */

/** Line, Column, or Win/Loss (which `.xlsx` calls `stacked`). */
export type SparklineType = 'line' | 'column' | 'winLoss';

export interface Sparkline {
  /** The data, with its sheet, as `Sheet1!B2:M2`. */
  ref: string;
  /** The cell it's drawn in, on the group's sheet. */
  location: CellRef;
}

/** How a group's vertical axis bounds are chosen. */
export type SparklineAxisBound = 'individual' | 'group' | 'custom';

export interface SparklineColors {
  series: Color;
  negative: Color;
  axis: Color;
  markers: Color;
  first: Color;
  last: Color;
  high: Color;
  low: Color;
}

/** Sparkline > Show: the points drawn in their own colour. */
export interface SparklineShow {
  high: boolean;
  low: boolean;
  first: boolean;
  last: boolean;
  negative: boolean;
  /** Line sparklines only: a marker on every point. */
  markers: boolean;
}

export interface SparklineGroup {
  type: SparklineType;
  sparklines: Sparkline[];
  colors: SparklineColors;
  show: SparklineShow;
  /** Line weight in points; Excel's default is 0.75. */
  lineWeight: number;
  /** Axis > Show Axis: a line at zero when the data crosses it. */
  showAxis: boolean;
  /** Hidden & Empty Cells. */
  emptyCells: 'gap' | 'zero' | 'span';
  /** Show data in hidden rows and columns. */
  showHidden: boolean;
  /** Axis > Plot Data Right-to-Left. */
  rightToLeft: boolean;
  minAxis: SparklineAxisBound;
  maxAxis: SparklineAxisBound;
  /** Custom bounds, used when `minAxis`/`maxAxis` is `custom`. */
  manualMin?: number;
  manualMax?: number;
  /** Axis > Date Axis Type: dates, as `Sheet1!B1:M1`, that space the points. */
  dateRange?: string;
}

/** Excel's colours for new sparklines: Accent 1, darker 50%, with Accent 2 for negatives. */
export const DEFAULT_SPARKLINE_COLORS: Readonly<SparklineColors> = Object.freeze({
  series: { theme: 4, tint: -0.499984740745262 },
  negative: { theme: 5 },
  axis: '#000000',
  markers: { theme: 4, tint: -0.499984740745262 },
  first: { theme: 4, tint: 0.39997558519241921 },
  last: { theme: 4, tint: 0.39997558519241921 },
  high: { theme: 4 },
  low: { theme: 4 },
});

/** A group as Create Sparklines makes it. */
export function createSparklineGroup(type: SparklineType, sparklines: Sparkline[]): SparklineGroup {
  return {
    type,
    sparklines,
    colors: { ...DEFAULT_SPARKLINE_COLORS },
    show: { high: false, low: false, first: false, last: false, negative: false, markers: false },
    lineWeight: 0.75,
    showAxis: false,
    emptyCells: 'gap',
    showHidden: false,
    rightToLeft: false,
    minAxis: 'individual',
    maxAxis: 'individual',
  };
}
