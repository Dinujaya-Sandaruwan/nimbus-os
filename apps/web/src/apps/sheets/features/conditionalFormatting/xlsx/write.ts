import { cellName } from '../../../shared/model/address';
import {
  usesFormat,
  type Cfvo,
  type CfRule,
  type DataBar,
  type IconSet,
} from '../../../shared/model/conditionalFormat';
import { boundsOf, formatSqref } from '../../../shared/model/rangeList';
import { dxfColorAttrs, dxfXml } from '../../../shared/ooxml/dxf';
import type { SheetWriteContext } from '../../../shared/ooxml/extension';
import { el, text, type Markup } from '../../../shared/ooxml/xml';

import { ruleFormulas } from './formulas';

/**
 * Conditional formats as Excel 2010 and later write them: each rule in a
 * `<conditionalFormatting>` for its ranges, and what Excel 2007's schema
 * can't hold (a data bar's axis, borders and negative colours, the newer
 * icon sets, icons picked one by one) in the worksheet's extLst, data bars
 * pointing there by id.
 */

export const X14_CF_URI = '{78C0D931-6437-407d-A8EE-F0AAD8098E7C}';
export const DATABAR_EXT_URI = '{B025F937-C7B1-47D3-B67F-A62EFF666E3E}';
export const NS_X14 = 'http://schemas.microsoft.com/office/spreadsheetml/2009/9/main';
export const NS_XM = 'http://schemas.microsoft.com/office/excel/2006/main';

const X14_SETS: ReadonlySet<string> = new Set(['3Stars', '3Triangles', '5Boxes']);

const TEXT_OPERATORS: Partial<Record<CfRule['type'], string>> = {
  containsText: 'containsText',
  notContainsText: 'notContains',
  beginsWith: 'beginsWith',
  endsWith: 'endsWith',
};

/** The id tying a rule to its extLst half: any GUID will do, so it's made from where the rule is. */
export function ruleGuid(sheetIndex: number, ruleIndex: number): string {
  const sheet = sheetIndex.toString(16).toUpperCase().padStart(4, '0');
  const rule = ruleIndex.toString(16).toUpperCase().padStart(12, '0');
  return `{6E2D59C0-${sheet}-4000-8000-${rule}}`;
}

/** Whether only the extLst can hold the rule. */
export function extOnly(rule: CfRule): boolean {
  return rule.type === 'iconSet' && (X14_SETS.has(rule.iconSet.name) || !!rule.iconSet.icons);
}

/** Excel 2007's cfvo: Automatic ends are the lowest and highest values there. */
function cfvoXml(cfvo: Cfvo): string {
  const type = cfvo.type === 'autoMin' ? 'min' : cfvo.type === 'autoMax' ? 'max' : cfvo.type;
  const valued = type !== 'min' && type !== 'max';
  return el('cfvo', {
    type,
    val: valued ? (cfvo.value ?? '0') : undefined,
    gte: cfvo.gte === false ? false : undefined,
  });
}

function iconSetAttrs(set: IconSet) {
  return {
    iconSet: set.name,
    showValue: set.showValue ? undefined : false,
    reverse: set.reverse ? true : undefined,
  };
}

function visualXml(rule: CfRule, id: string): Markup {
  switch (rule.type) {
    case 'dataBar': {
      const bar = rule.dataBar;
      return [
        el(
          'dataBar',
          { showValue: bar.showValue ? undefined : false },
          cfvoXml(bar.min),
          cfvoXml(bar.max),
          el('color', dxfColorAttrs(bar.color)),
        ),
        el(
          'extLst',
          {},
          el('ext', { uri: DATABAR_EXT_URI, 'xmlns:x14': NS_X14 }, el('x14:id', {}, id)),
        ),
      ];
    }
    case 'colorScale': {
      const stops = rule.colorScale.stops;
      return el(
        'colorScale',
        {},
        stops.map((stop) => cfvoXml(stop.cfvo)),
        stops.map((stop) => el('color', dxfColorAttrs(stop.color))),
      );
    }
    case 'iconSet':
      return el('iconSet', iconSetAttrs(rule.iconSet), rule.iconSet.thresholds.map(cfvoXml));
    default:
      return undefined;
  }
}

function ruleXml(rule: CfRule, priority: number, id: string, ctx: SheetWriteContext): string {
  const bounds = boundsOf(rule.ranges);
  const ref = cellName(bounds?.top ?? 0, bounds?.left ?? 0);
  const textRule = TEXT_OPERATORS[rule.type];
  return el(
    'cfRule',
    {
      type: rule.type,
      dxfId: usesFormat(rule) && rule.format ? ctx.addDxf(dxfXml(rule.format)) : undefined,
      priority,
      stopIfTrue: rule.stopIfTrue ? true : undefined,
      operator: rule.type === 'cellIs' ? rule.operator : textRule,
      text: 'text' in rule && !rule.text.startsWith('=') ? rule.text : undefined,
      timePeriod: rule.type === 'timePeriod' ? rule.period : undefined,
      ...(rule.type === 'top10' && {
        percent: rule.percent ? true : undefined,
        bottom: rule.bottom ? true : undefined,
        rank: rule.rank,
      }),
      ...(rule.type === 'aboveAverage' && {
        aboveAverage: rule.below ? false : undefined,
        equalAverage: rule.equal ? true : undefined,
        stdDev: rule.stdDev || undefined,
      }),
    },
    ruleFormulas(rule, ref).map((formula) => el('formula', {}, text(formula))),
    visualXml(rule, id),
  );
}

/** The `<conditionalFormatting>` elements, a run of rules on the same ranges sharing one. */
export function writeConditionalFormats(ctx: SheetWriteContext): Markup {
  const rules = ctx.sheet.conditionalFormats ?? [];
  const groups: { sqref: string; rules: string[] }[] = [];
  rules.forEach((rule, i) => {
    if (extOnly(rule) || !rule.ranges.length) return;
    const sqref = formatSqref(rule.ranges);
    const markup = ruleXml(rule, i + 1, ruleGuid(ctx.index, i), ctx);
    const last = groups[groups.length - 1];
    if (last?.sqref === sqref) last.rules.push(markup);
    else groups.push({ sqref, rules: [markup] });
  });
  return groups.map((group) => el('conditionalFormatting', { sqref: group.sqref }, group.rules));
}

function x14Cfvo(cfvo: Cfvo): string {
  const valued = cfvo.type !== 'min' && cfvo.type !== 'max' && !cfvo.type.startsWith('auto');
  return el(
    'x14:cfvo',
    { type: cfvo.type, gte: cfvo.gte === false ? false : undefined },
    valued && el('xm:f', {}, text(cfvo.value ?? '0')),
  );
}

function x14DataBar(bar: DataBar): string {
  return el(
    'x14:dataBar',
    {
      minLength: bar.minLength,
      maxLength: bar.maxLength,
      gradient: bar.gradient ? undefined : false,
      border: bar.border ? true : undefined,
      direction: bar.direction === 'context' ? undefined : bar.direction,
      negativeBarColorSameAsPositive: bar.negativeSameAsPositive ? true : undefined,
      negativeBarBorderColorSameAsPositive: bar.negativeBorderSameAsPositive ? undefined : false,
      axisPosition: bar.axisPosition === 'automatic' ? undefined : bar.axisPosition,
    },
    x14Cfvo(bar.min),
    x14Cfvo(bar.max),
    el('x14:borderColor', dxfColorAttrs(bar.borderColor)),
    el('x14:negativeFillColor', dxfColorAttrs(bar.negativeColor)),
    el('x14:negativeBorderColor', dxfColorAttrs(bar.negativeBorderColor)),
    el('x14:axisColor', dxfColorAttrs(bar.axisColor)),
  );
}

function x14IconSet(set: IconSet): string {
  return el(
    'x14:iconSet',
    { ...iconSetAttrs(set), custom: set.icons ? true : undefined },
    set.thresholds.map(x14Cfvo),
    set.icons?.map((icon) =>
      el('x14:cfIcon', { iconSet: icon?.set ?? 'NoIcons', iconId: icon?.index ?? 0 }),
    ),
  );
}

/** The extLst's `<ext>` with the data bars' Excel 2010 halves and the rules only it can hold. */
export function writeX14ConditionalFormats(ctx: SheetWriteContext): Markup {
  const parts: string[] = [];
  (ctx.sheet.conditionalFormats ?? []).forEach((rule, i) => {
    if (!rule.ranges.length) return;
    let body: string;
    if (rule.type === 'dataBar') body = x14DataBar(rule.dataBar);
    else if (rule.type === 'iconSet' && extOnly(rule)) body = x14IconSet(rule.iconSet);
    else return;
    const id = ruleGuid(ctx.index, i);
    const priority = rule.type === 'dataBar' ? undefined : i + 1;
    parts.push(
      el(
        'x14:conditionalFormatting',
        { 'xmlns:xm': NS_XM },
        el('x14:cfRule', { type: rule.type, priority, id }, body),
        el('xm:sqref', {}, formatSqref(rule.ranges)),
      ),
    );
  });
  if (!parts.length) return undefined;
  return el(
    'ext',
    { uri: X14_CF_URI, 'xmlns:x14': NS_X14 },
    el('x14:conditionalFormattings', {}, parts),
  );
}
