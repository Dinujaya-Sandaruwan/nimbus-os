import type { RangeRef } from '../../../shared/model/address';
import type { CfRule, DiffFormat } from '../../../shared/model/conditionalFormat';
import { rangeListsOverlap, subtractRanges } from '../../../shared/model/rangeList';

/**
 * Editing a sheet's rule list as the Conditional Formatting menu and the
 * Rules Manager do. Every function returns a new list; the first rule
 * has the highest priority.
 */

/** Adds a rule as Excel does: on top, so it wins over the rules already there. */
export function addRule(rules: readonly CfRule[] | undefined, rule: CfRule): CfRule[] {
  return [rule, ...(rules ?? [])];
}

/**
 * Clear Rules from Selected Cells: each rule stops applying to `ranges`,
 * and a rule left with no cells goes.
 */
export function clearRulesIn(
  rules: readonly CfRule[] | undefined,
  ranges: readonly RangeRef[],
): CfRule[] {
  const kept: CfRule[] = [];
  for (const rule of rules ?? []) {
    if (!rangeListsOverlap(rule.ranges, ranges)) {
      kept.push(rule);
      continue;
    }
    const left = subtractRanges(rule.ranges, ranges);
    if (left.length) kept.push({ ...rule, ranges: left });
  }
  return kept;
}

/** The indexes of the rules touching `ranges`, as Show formatting rules for: Current Selection lists. */
export function rulesTouching(
  rules: readonly CfRule[] | undefined,
  ranges: readonly RangeRef[],
): number[] {
  const found: number[] = [];
  (rules ?? []).forEach((rule, i) => {
    if (rangeListsOverlap(rule.ranges, ranges)) found.push(i);
  });
  return found;
}

/** Moves the rule at `index` up (-1) or down (1) the order, as the Rules Manager's arrows do. */
export function moveRule(rules: readonly CfRule[], index: number, step: -1 | 1): CfRule[] {
  const to = index + step;
  const next = [...rules];
  const [rule] = next.splice(index, 1);
  if (!rule || to < 0 || to > next.length) return [...rules];
  next.splice(to, 0, rule);
  return next;
}

/** Duplicate Rule: a copy right after the original, just below it in priority. */
export function duplicateRule(rules: readonly CfRule[], index: number): CfRule[] {
  const rule = rules[index];
  if (!rule) return [...rules];
  const copy = structuredClone(rule);
  return [...rules.slice(0, index + 1), copy, ...rules.slice(index + 1)];
}

/**
 * What a quick dialog's box holds as a rule formula: `=` and a formula is
 * that formula, a number stays a number, and anything else is text.
 */
export function inputToFormula(input: string): string {
  const text = input.trim();
  if (text.startsWith('=')) return text.slice(1);
  if (text !== '' && Number.isFinite(Number(text))) return String(Number(text));
  return `"${input.replace(/"/g, '""')}"`;
}

/** The other way: a rule formula as the dialogs' boxes show it. */
export function formulaToInput(formula: string): string {
  const quoted = /^"((?:[^"]|"")*)"$/.exec(formula);
  if (quoted) return (quoted[1] ?? '').replace(/""/g, '"');
  if (formula !== '' && Number.isFinite(Number(formula))) return formula;
  return `=${formula}`;
}

const OPERATOR_TEXT: Record<string, string> = {
  equal: '=',
  notEqual: '<>',
  greaterThan: '>',
  lessThan: '<',
  greaterThanOrEqual: '>=',
  lessThanOrEqual: '<=',
};

const PERIOD_TEXT: Record<string, string> = {
  yesterday: 'Yesterday',
  today: 'Today',
  tomorrow: 'Tomorrow',
  last7Days: 'Last 7 Days',
  lastWeek: 'Last Week',
  thisWeek: 'This Week',
  nextWeek: 'Next Week',
  lastMonth: 'Last Month',
  thisMonth: 'This Month',
  nextMonth: 'Next Month',
};

const shown = (formula: string) => {
  const input = formulaToInput(formula);
  return input.startsWith('=') || Number.isFinite(Number(input)) ? input : `"${input}"`;
};

/** The rule as the Rules Manager's Rule column describes it. */
export function describeRule(rule: CfRule): string {
  switch (rule.type) {
    case 'cellIs':
      if (rule.operator === 'between' || rule.operator === 'notBetween')
        return `Cell Value ${rule.operator === 'between' ? 'between' : 'not between'} ${shown(rule.formula1)} and ${shown(rule.formula2 ?? rule.formula1)}`;
      return `Cell Value ${OPERATOR_TEXT[rule.operator] ?? ''} ${shown(rule.formula1)}`;
    case 'expression':
      return `Formula: =${rule.formula}`;
    case 'containsText':
      return `Cell Value contains "${rule.text}"`;
    case 'notContainsText':
      return `Cell Value does not contain "${rule.text}"`;
    case 'beginsWith':
      return `Cell Value begins with "${rule.text}"`;
    case 'endsWith':
      return `Cell Value ends with "${rule.text}"`;
    case 'containsBlanks':
      return 'Blanks';
    case 'notContainsBlanks':
      return 'No Blanks';
    case 'containsErrors':
      return 'Errors';
    case 'notContainsErrors':
      return 'No Errors';
    case 'timePeriod':
      return PERIOD_TEXT[rule.period] ?? rule.period;
    case 'duplicateValues':
      return 'Duplicate Values';
    case 'uniqueValues':
      return 'Unique Values';
    case 'top10':
      return `${rule.bottom ? 'Bottom' : 'Top'} ${String(rule.rank)}${rule.percent ? '%' : ''}`;
    case 'aboveAverage': {
      const side = rule.below ? 'below' : 'above';
      if (rule.stdDev) return `${String(rule.stdDev)} std dev ${side} Average`;
      const word = rule.below ? 'Below' : 'Above';
      return rule.equal ? `Equal to or ${side} Average` : `${word} Average`;
    }
    case 'dataBar':
      return 'Data Bar';
    case 'colorScale':
      return 'Graded Color Scale';
    case 'iconSet':
      return 'Icon Set';
  }
}

/** The Highlight Cells Rules' preset formats, as the quick dialogs' drop-down lists them. */
export const FORMAT_PRESETS: readonly { label: string; format: DiffFormat }[] = [
  {
    label: 'Light Red Fill with Dark Red Text',
    format: { fontColor: '#9C0006', fill: { pattern: 'solid', color: '#FFC7CE' } },
  },
  {
    label: 'Yellow Fill with Dark Yellow Text',
    format: { fontColor: '#9C5700', fill: { pattern: 'solid', color: '#FFEB9C' } },
  },
  {
    label: 'Green Fill with Dark Green Text',
    format: { fontColor: '#006100', fill: { pattern: 'solid', color: '#C6EFCE' } },
  },
  { label: 'Light Red Fill', format: { fill: { pattern: 'solid', color: '#FFC7CE' } } },
  { label: 'Red Text', format: { fontColor: '#9C0006' } },
  {
    label: 'Red Border',
    format: {
      borderTop: { style: 'thin', color: '#9C0006' },
      borderBottom: { style: 'thin', color: '#9C0006' },
      borderLeft: { style: 'thin', color: '#9C0006' },
      borderRight: { style: 'thin', color: '#9C0006' },
    },
  },
];
