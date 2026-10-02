import type { RangeRef } from '../../../shared/model/address';
import {
  createColorScale,
  createDataBar,
  createIconSet,
  type CfRule,
  type Cfvo,
} from '../../../shared/model/conditionalFormat';

/**
 * The New Formatting Rule dialog's six rule types, the rules each starts
 * with, and what keeps OK from making one.
 */

export type RuleKind = 'values' | 'contains' | 'topBottom' | 'average' | 'uniqueDup' | 'formula';

export const RULE_KINDS: readonly (readonly [RuleKind, string])[] = [
  ['values', 'Format all cells based on their values'],
  ['contains', 'Format only cells that contain'],
  ['topBottom', 'Format only top or bottom ranked values'],
  ['average', 'Format only values that are above or below average'],
  ['uniqueDup', 'Format only unique or duplicate values'],
  ['formula', 'Use a formula to determine which cells to format'],
];

export function kindOf(rule: CfRule): RuleKind {
  switch (rule.type) {
    case 'dataBar':
    case 'colorScale':
    case 'iconSet':
      return 'values';
    case 'top10':
      return 'topBottom';
    case 'aboveAverage':
      return 'average';
    case 'duplicateValues':
    case 'uniqueValues':
      return 'uniqueDup';
    case 'expression':
      return 'formula';
    default:
      return 'contains';
  }
}

/** The rule a rule type starts with when it's picked in the dialog, as Excel's defaults are. */
export function defaultRule(kind: RuleKind, ranges: RangeRef[]): CfRule {
  const base = { ranges, stopIfTrue: false };
  switch (kind) {
    case 'values':
      return { ...base, type: 'colorScale', colorScale: createColorScale('#F8696B', '#63BE7B') };
    case 'contains':
      return { ...base, type: 'cellIs', operator: 'between', formula1: '', formula2: '' };
    case 'topBottom':
      return { ...base, type: 'top10', rank: 10, bottom: false, percent: false };
    case 'average':
      return { ...base, type: 'aboveAverage', below: false, equal: false, stdDev: 0 };
    case 'uniqueDup':
      return { ...base, type: 'duplicateValues' };
    case 'formula':
      return { ...base, type: 'expression', formula: '' };
  }
}

/** The values style's Format Style choices, turned into each other keeping the ranges. */
export type ValueStyle = 'scale2' | 'scale3' | 'dataBar' | 'iconSet';

export function valueStyleOf(rule: CfRule): ValueStyle | undefined {
  if (rule.type === 'colorScale') return rule.colorScale.stops.length === 3 ? 'scale3' : 'scale2';
  if (rule.type === 'dataBar') return 'dataBar';
  if (rule.type === 'iconSet') return 'iconSet';
  return undefined;
}

export function withValueStyle(rule: CfRule, style: ValueStyle): CfRule {
  const base = { ranges: rule.ranges, stopIfTrue: rule.stopIfTrue };
  switch (style) {
    case 'scale2':
      return { ...base, type: 'colorScale', colorScale: createColorScale('#F8696B', '#63BE7B') };
    case 'scale3':
      return {
        ...base,
        type: 'colorScale',
        colorScale: createColorScale('#F8696B', '#63BE7B', '#FFEB84'),
      };
    case 'dataBar':
      return { ...base, type: 'dataBar', dataBar: createDataBar('#638EC6') };
    case 'iconSet':
      return { ...base, type: 'iconSet', iconSet: createIconSet('3TrafficLights1') };
  }
}

const needsValue = (cfvo: Cfvo) => !['min', 'max', 'autoMin', 'autoMax'].includes(cfvo.type);

/** Why OK can't make the rule yet, in Excel's words, or undefined when it can. */
export function ruleProblem(rule: CfRule): string | undefined {
  const empty = (text: string | undefined) => (text ?? '').trim() === '';
  switch (rule.type) {
    case 'cellIs':
      if (empty(rule.formula1) || (rule.formula2 !== undefined && empty(rule.formula2)))
        return 'Enter a value or a formula.';
      return undefined;
    case 'expression':
      return empty(rule.formula) ? 'Enter a formula.' : undefined;
    case 'top10':
      if (!Number.isInteger(rule.rank) || rule.rank < 1 || rule.rank > (rule.percent ? 100 : 1000))
        return `Enter a whole number between 1 and ${rule.percent ? '100' : '1000'}.`;
      return undefined;
    case 'colorScale':
      return rule.colorScale.stops.some((stop) => needsValue(stop.cfvo) && empty(stop.cfvo.value))
        ? 'Enter a value for each point.'
        : undefined;
    case 'dataBar':
      return [rule.dataBar.min, rule.dataBar.max].some(
        (cfvo) => needsValue(cfvo) && empty(cfvo.value),
      )
        ? 'Enter a value for the Minimum and Maximum.'
        : undefined;
    case 'iconSet':
      return rule.iconSet.thresholds.slice(1).some((cfvo) => empty(cfvo.value))
        ? 'Enter a value for each icon.'
        : undefined;
    default:
      return undefined;
  }
}
