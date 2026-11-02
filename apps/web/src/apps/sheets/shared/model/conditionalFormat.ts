import type { RangeRef } from './address';
import type { BorderEdge, Color, Fill, Underline } from './styles';

/**
 * Conditional formats, as Home > Conditional Formatting makes them and
 * `.xlsx` keeps them: rules, each applying to a list of ranges, kept on
 * the sheet in priority order (the first rule wins where formats clash).
 * Formulas are kept without their `=`, written for the top-left cell of
 * the rule's ranges, and shift for the other cells as a copied formula
 * would.
 */

/**
 * A differential format (a `<dxf>`): only what the rule changes, laid
 * over the cell's own style.
 */
export interface DiffFormat {
  fontColor?: Color;
  bold?: boolean;
  italic?: boolean;
  underline?: Underline;
  strike?: boolean;
  fill?: Fill;
  borderTop?: BorderEdge;
  borderBottom?: BorderEdge;
  borderLeft?: BorderEdge;
  borderRight?: BorderEdge;
  numFmt?: string;
}

/** Cell Value rules' comparisons, as `.xlsx` names them. */
export type CfOperator =
  | 'between'
  | 'notBetween'
  | 'equal'
  | 'notEqual'
  | 'greaterThan'
  | 'lessThan'
  | 'greaterThanOrEqual'
  | 'lessThanOrEqual';

export type TextRuleType = 'containsText' | 'notContainsText' | 'beginsWith' | 'endsWith';

/** A Date Occurring's choices. */
export type TimePeriod =
  | 'yesterday'
  | 'today'
  | 'tomorrow'
  | 'last7Days'
  | 'lastWeek'
  | 'thisWeek'
  | 'nextWeek'
  | 'lastMonth'
  | 'thisMonth'
  | 'nextMonth';

/**
 * Where a data bar, colour scale or icon threshold sits: the lowest or
 * highest value, a number, a percent of the way from lowest to highest, a
 * percentile, or a formula's value. `autoMin` and `autoMax` are Excel
 * 2010's Automatic, which keeps 0 in a data bar's scale.
 */
export type CfvoType =
  'min' | 'max' | 'num' | 'percent' | 'percentile' | 'formula' | 'autoMin' | 'autoMax';

export interface Cfvo {
  type: CfvoType;
  /** A number, or a formula without `=`, for the types that take one. */
  value?: string;
  /** For icon thresholds: the value must be at least this (true) or above it (false). */
  gte?: boolean;
}

export interface DataBar {
  min: Cfvo;
  max: Cfvo;
  color: Color;
  /** Fades to white at the end, as Gradient Fill does; Solid Fill otherwise. */
  gradient: boolean;
  /** A border in `borderColor` around the bar. */
  border: boolean;
  borderColor: Color;
  /** Negative bars: their own fill and border colours, or the positive ones. */
  negativeColor: Color;
  negativeBorderColor: Color;
  negativeSameAsPositive: boolean;
  negativeBorderSameAsPositive: boolean;
  /** Where the axis between negative and positive bars goes. */
  axisPosition: 'automatic' | 'middle' | 'none';
  axisColor: Color;
  direction: 'context' | 'leftToRight' | 'rightToLeft';
  /** False for Show Bar Only. */
  showValue: boolean;
  /** The shortest and longest bar, in percent of the cell's width. */
  minLength: number;
  maxLength: number;
}

/** Two or three stops, lowest first, the cell's fill blending between their colours. */
export interface ColorScale {
  stops: { cfvo: Cfvo; color: Color }[];
}

/** Excel's icon sets, by their `.xlsx` names; the last three are Excel 2010's. */
export const ICON_SET_NAMES = [
  '3Arrows',
  '3ArrowsGray',
  '3Flags',
  '3TrafficLights1',
  '3TrafficLights2',
  '3Signs',
  '3Symbols',
  '3Symbols2',
  '4Arrows',
  '4ArrowsGray',
  '4RedToBlack',
  '4Rating',
  '4TrafficLights',
  '5Arrows',
  '5ArrowsGray',
  '5Rating',
  '5Quarters',
  '3Stars',
  '3Triangles',
  '5Boxes',
] as const;

export type IconSetName = (typeof ICON_SET_NAMES)[number];

/** An icon: the set it comes from and its place in it, 0 being the lowest values'. */
export interface CfIcon {
  set: IconSetName;
  index: number;
}

export interface IconSet {
  name: IconSetName;
  /** One per icon, lowest first; the first is where the lowest icon starts (percent 0). */
  thresholds: Cfvo[];
  /** Reverse Icon Order. */
  reverse: boolean;
  /** False for Show Icon Only. */
  showValue: boolean;
  /**
   * Icons picked one by one, lowest values' first; null shows No Cell Icon.
   * Absent when the set's own icons show.
   */
  icons?: (CfIcon | null)[];
}

interface RuleBase {
  /** The cells the rule formats. */
  ranges: RangeRef[];
  /** Stop If True: rules after this one don't apply to cells it formats. */
  stopIfTrue: boolean;
  /** What the rule does to cells it applies to; unused by bars, scales and icons. */
  format?: DiffFormat;
}

/** One rule of the Rules Manager. */
export type CfRule = RuleBase &
  (
    | { type: 'cellIs'; operator: CfOperator; formula1: string; formula2?: string }
    | { type: 'expression'; formula: string }
    /** `text` is the text to find, or `=` and a formula giving it. */
    | { type: TextRuleType; text: string }
    | { type: 'containsBlanks' | 'notContainsBlanks' | 'containsErrors' | 'notContainsErrors' }
    | { type: 'timePeriod'; period: TimePeriod }
    | { type: 'duplicateValues' | 'uniqueValues' }
    | { type: 'top10'; bottom: boolean; percent: boolean; rank: number }
    /** Above or below the average, or (`stdDev` 1 to 3) that many standard deviations from it. */
    | { type: 'aboveAverage'; below: boolean; equal: boolean; stdDev: number }
    | { type: 'dataBar'; dataBar: DataBar }
    | { type: 'colorScale'; colorScale: ColorScale }
    | { type: 'iconSet'; iconSet: IconSet }
  );

export type CfRuleType = CfRule['type'];

/** How many icons a set has. */
export function iconCount(name: IconSetName): 3 | 4 | 5 {
  return Number(name[0]) as 3 | 4 | 5;
}

/** Excel's thresholds for a new icon set: percents splitting the range evenly. */
export function defaultThresholds(count: number): Cfvo[] {
  return Array.from({ length: count }, (_, i) => ({
    type: 'percent' as const,
    value: String(Math.round((i * 100) / count)),
    gte: true,
  }));
}

export function createIconSet(name: IconSetName): IconSet {
  return {
    name,
    thresholds: defaultThresholds(iconCount(name)),
    reverse: false,
    showValue: true,
  };
}

/** A data bar as the gallery's presets make one: Automatic ends, Excel 2010's defaults. */
export function createDataBar(color: Color, gradient = true): DataBar {
  return {
    min: { type: 'autoMin' },
    max: { type: 'autoMax' },
    color,
    gradient,
    border: gradient,
    borderColor: color,
    negativeColor: '#FF0000',
    negativeBorderColor: '#FF0000',
    negativeSameAsPositive: false,
    negativeBorderSameAsPositive: true,
    axisPosition: 'automatic',
    axisColor: '#000000',
    direction: 'context',
    showValue: true,
    minLength: 0,
    maxLength: 100,
  };
}

/** A colour scale from the lowest value's colour to the highest's, through `mid` at the 50th percentile. */
export function createColorScale(low: Color, high: Color, mid?: Color): ColorScale {
  const stops: ColorScale['stops'] = [{ cfvo: { type: 'min' }, color: low }];
  if (mid !== undefined) stops.push({ cfvo: { type: 'percentile', value: '50' }, color: mid });
  stops.push({ cfvo: { type: 'max' }, color: high });
  return { stops };
}

/** Whether the rule formats cells with a DiffFormat, rather than drawing bars, scales or icons. */
export function usesFormat(rule: CfRule): boolean {
  return rule.type !== 'dataBar' && rule.type !== 'colorScale' && rule.type !== 'iconSet';
}
