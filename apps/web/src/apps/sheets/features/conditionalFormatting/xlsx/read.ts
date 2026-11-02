import type { RangeRef } from '../../../shared/model/address';
import {
  createDataBar,
  ICON_SET_NAMES,
  type Cfvo,
  type CfvoType,
  type CfIcon,
  type CfOperator,
  type CfRule,
  type DataBar,
  type DiffFormat,
  type IconSet,
  type IconSetName,
  type TextRuleType,
  type TimePeriod,
} from '../../../shared/model/conditionalFormat';
import { parseSqref } from '../../../shared/model/rangeList';
import type { Sheet } from '../../../shared/model/sheet';
import { readDxf, readDxfColor } from '../../../shared/ooxml/dxf';
import type { SheetReadContext } from '../../../shared/ooxml/extension';
import {
  attr,
  boolAttr,
  find,
  findAll,
  kid,
  kids,
  numAttr,
  textOf,
} from '../../../shared/ooxml/xml';

import { textFromFormula } from './formulas';
import { NS_X14 } from './write';

/**
 * Reads conditional formats back: the `<conditionalFormatting>` elements
 * first, then the extLst's Excel 2010 rules, which add to the data bars
 * they share an id with and slot the rules only they hold in by priority.
 */

interface Entry {
  rule: CfRule;
  priority: number;
  id?: string;
}

const read = new WeakMap<Sheet, Entry[]>();

const CFVO_TYPES: readonly string[] = [
  'min',
  'max',
  'num',
  'percent',
  'percentile',
  'formula',
  'autoMin',
  'autoMax',
];
const OPERATORS: readonly string[] = [
  'between',
  'notBetween',
  'equal',
  'notEqual',
  'greaterThan',
  'lessThan',
  'greaterThanOrEqual',
  'lessThanOrEqual',
];
const PERIODS: readonly string[] = [
  'yesterday',
  'today',
  'tomorrow',
  'last7Days',
  'lastWeek',
  'thisWeek',
  'nextWeek',
  'lastMonth',
  'thisMonth',
  'nextMonth',
];
const TEXT_TYPES: readonly string[] = ['containsText', 'notContainsText', 'beginsWith', 'endsWith'];
const PLAIN_TYPES: readonly string[] = [
  'containsBlanks',
  'notContainsBlanks',
  'containsErrors',
  'notContainsErrors',
  'duplicateValues',
  'uniqueValues',
];

function readCfvo(node: Element, withGte: boolean): Cfvo {
  const type = attr(node, 'type') ?? 'min';
  const value = attr(node, 'val') ?? (kid(node, 'f') ? textOf(kid(node, 'f')) : undefined);
  const cfvo: Cfvo = { type: (CFVO_TYPES.includes(type) ? type : 'min') as CfvoType };
  if (value !== undefined && !['min', 'max', 'autoMin', 'autoMax'].includes(cfvo.type))
    cfvo.value = value;
  if (withGte) cfvo.gte = boolAttr(node, 'gte', true);
  return cfvo;
}

function readIconSet(node: Element | undefined): IconSet {
  const name = attr(node, 'iconSet') ?? '3TrafficLights1';
  const set: IconSet = {
    name: ((ICON_SET_NAMES as readonly string[]).includes(name)
      ? name
      : '3TrafficLights1') as IconSetName,
    thresholds: kids(node, 'cfvo').map((cfvo) => readCfvo(cfvo, true)),
    reverse: boolAttr(node, 'reverse', false),
    showValue: boolAttr(node, 'showValue', true),
  };
  const icons = kids(node, 'cfIcon');
  if (icons.length)
    set.icons = icons.map((icon): CfIcon | null => {
      const iconSet = attr(icon, 'iconSet') ?? '';
      if (!(ICON_SET_NAMES as readonly string[]).includes(iconSet)) return null;
      return { set: iconSet as IconSetName, index: numAttr(icon, 'iconId') ?? 0 };
    });
  return set;
}

/** Excel 2007's data bar: a gradient, no border, 10% to 90% of the cell. */
function readDataBar(node: Element | undefined): DataBar {
  const cfvos = kids(node, 'cfvo');
  return {
    ...createDataBar(readDxfColor(kid(node, 'color') ?? kid(node, 'fillColor')) ?? '#638EC6'),
    border: false,
    min: cfvos[0] ? readCfvo(cfvos[0], false) : { type: 'min' },
    max: cfvos[1] ? readCfvo(cfvos[1], false) : { type: 'max' },
    minLength: numAttr(node, 'minLength') ?? 10,
    maxLength: numAttr(node, 'maxLength') ?? 90,
    showValue: boolAttr(node, 'showValue', true),
  };
}

/** Lays Excel 2010's `<x14:dataBar>` over a data bar. */
function applyX14DataBar(bar: DataBar, node: Element): void {
  const cfvos = kids(node, 'cfvo');
  if (cfvos[0]) bar.min = readCfvo(cfvos[0], false);
  if (cfvos[1]) bar.max = readCfvo(cfvos[1], false);
  bar.minLength = numAttr(node, 'minLength') ?? 10;
  bar.maxLength = numAttr(node, 'maxLength') ?? 90;
  bar.gradient = boolAttr(node, 'gradient', true);
  bar.border = boolAttr(node, 'border', false);
  const direction = attr(node, 'direction');
  bar.direction =
    direction === 'leftToRight' || direction === 'rightToLeft' ? direction : 'context';
  bar.negativeSameAsPositive = boolAttr(node, 'negativeBarColorSameAsPositive', false);
  bar.negativeBorderSameAsPositive = boolAttr(node, 'negativeBarBorderColorSameAsPositive', true);
  const axis = attr(node, 'axisPosition');
  bar.axisPosition = axis === 'middle' || axis === 'none' ? axis : 'automatic';
  const color = (name: string) => readDxfColor(kid(node, name));
  bar.color = color('fillColor') ?? bar.color;
  bar.borderColor = color('borderColor') ?? bar.borderColor;
  bar.negativeColor = color('negativeFillColor') ?? bar.negativeColor;
  bar.negativeBorderColor = color('negativeBorderColor') ?? bar.negativeBorderColor;
  bar.axisColor = color('axisColor') ?? bar.axisColor;
}

/** A `<cfRule>` (or `<x14:cfRule>`) as a rule, or undefined for one Sheets doesn't know. */
function readRule(
  node: Element,
  ranges: RangeRef[],
  formulas: string[],
  format: DiffFormat | undefined,
): CfRule | undefined {
  const type = attr(node, 'type') ?? '';
  const base = { ranges, stopIfTrue: boolAttr(node, 'stopIfTrue', false) };
  const formatted = { ...base, format };
  const [formula1 = '', formula2] = formulas;
  if (type === 'cellIs') {
    const operator = attr(node, 'operator') ?? 'equal';
    if (!OPERATORS.includes(operator) || !formula1) return undefined;
    const between = operator === 'between' || operator === 'notBetween';
    return {
      ...formatted,
      type,
      operator: operator as CfOperator,
      formula1,
      ...(between && { formula2: formula2 ?? formula1 }),
    };
  }
  if (type === 'expression')
    return formula1 ? { ...formatted, type, formula: formula1 } : undefined;
  if (TEXT_TYPES.includes(type)) {
    const text = attr(node, 'text') ?? textFromFormula(type as TextRuleType, formula1);
    return text === undefined ? undefined : { ...formatted, type: type as TextRuleType, text };
  }
  if (PLAIN_TYPES.includes(type)) return { ...formatted, type } as CfRule;
  if (type === 'timePeriod') {
    const period = attr(node, 'timePeriod') ?? '';
    return PERIODS.includes(period)
      ? { ...formatted, type, period: period as TimePeriod }
      : undefined;
  }
  if (type === 'top10')
    return {
      ...formatted,
      type,
      rank: numAttr(node, 'rank') ?? 10,
      percent: boolAttr(node, 'percent', false),
      bottom: boolAttr(node, 'bottom', false),
    };
  if (type === 'aboveAverage')
    return {
      ...formatted,
      type,
      below: !boolAttr(node, 'aboveAverage', true),
      equal: boolAttr(node, 'equalAverage', false),
      stdDev: numAttr(node, 'stdDev') ?? 0,
    };
  if (type === 'dataBar') {
    const bar = kid(node, 'dataBar');
    const dataBar = readDataBar(bar);
    // A rule only the extLst holds is all Excel 2010.
    if (bar?.namespaceURI === NS_X14) applyX14DataBar(dataBar, bar);
    return { ...base, type, dataBar };
  }
  if (type === 'colorScale') {
    const scale = kid(node, 'colorScale');
    const colors = kids(scale, 'color');
    const stops = kids(scale, 'cfvo').map((cfvo, i) => ({
      cfvo: readCfvo(cfvo, false),
      color: readDxfColor(colors[i]) ?? '#FFFFFF',
    }));
    return stops.length >= 2 ? { ...base, type, colorScale: { stops } } : undefined;
  }
  if (type === 'iconSet') return { ...base, type, iconSet: readIconSet(kid(node, 'iconSet')) };
  return undefined;
}

function settle(sheet: Sheet, entries: Entry[]): void {
  read.set(sheet, entries);
  const sorted = [...entries].sort((a, b) => a.priority - b.priority);
  sheet.conditionalFormats = sorted.length ? sorted.map((entry) => entry.rule) : undefined;
}

/** Reads the worksheet's `<conditionalFormatting>` elements. */
export function readConditionalFormats(elements: Element[], ctx: SheetReadContext): void {
  const entries: Entry[] = [];
  for (const group of elements) {
    const ranges = parseSqref(attr(group, 'sqref'));
    if (!ranges.length) continue;
    for (const node of kids(group, 'cfRule')) {
      const dxfId = numAttr(node, 'dxfId');
      const dxf = dxfId === undefined ? undefined : ctx.dxfs[dxfId];
      const formulas = kids(node, 'formula').map((formula) => textOf(formula));
      const rule = readRule(node, ranges, formulas, dxf ? readDxf(dxf) : undefined);
      if (!rule) continue;
      const id = find(kid(node, 'extLst'), 'id');
      entries.push({
        rule,
        priority: numAttr(node, 'priority') ?? Number.MAX_SAFE_INTEGER,
        id: id ? textOf(id).toUpperCase() : undefined,
      });
    }
  }
  settle(ctx.sheet, [...(read.get(ctx.sheet) ?? []), ...entries]);
}

/** Reads the extLst's Excel 2010 conditional formats. */
export function readX14ConditionalFormats(exts: Element[], ctx: SheetReadContext): void {
  const entries = [...(read.get(ctx.sheet) ?? [])];
  for (const group of exts.flatMap((ext) => findAll(ext, 'conditionalFormatting'))) {
    const ranges = parseSqref(textOf(kid(group, 'sqref')));
    for (const node of kids(group, 'cfRule')) {
      const id = attr(node, 'id')?.toUpperCase();
      const main = id ? entries.find((entry) => entry.id === id) : undefined;
      const bar = kid(node, 'dataBar');
      if (main?.rule.type === 'dataBar' && bar) {
        applyX14DataBar(main.rule.dataBar, bar);
        continue;
      }
      if (main || !ranges.length) continue;
      const formulas = kids(node, 'f').map((formula) => textOf(formula));
      const dxf = kid(node, 'dxf');
      const rule = readRule(node, ranges, formulas, dxf ? readDxf(dxf) : undefined);
      if (rule)
        entries.push({ rule, priority: numAttr(node, 'priority') ?? Number.MAX_SAFE_INTEGER });
    }
  }
  settle(ctx.sheet, entries);
}
