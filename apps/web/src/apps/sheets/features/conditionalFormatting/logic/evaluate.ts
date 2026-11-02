import type { ThemeColors } from '@/components/office/theme';

import type { FormulaResult } from '../../../shared/engine/engine';
import type { DateSystem } from '../../../shared/format/dates';
import type { CellRef } from '../../../shared/model/address';
import { getValue } from '../../../shared/model/cells';
import {
  usesFormat,
  type CfIcon,
  type CfRule,
  type DiffFormat,
} from '../../../shared/model/conditionalFormat';
import { boundsOf, rangesContain } from '../../../shared/model/rangeList';
import type { Sheet } from '../../../shared/model/sheet';
import type { Color } from '../../../shared/model/styles';
import type { CellValue } from '../../../shared/model/values';

import { resolveColor } from './colors';
import {
  compareCell,
  duplicateKey,
  firstValue,
  inTimePeriod,
  isBlankText,
  isTruthy,
  matchText,
} from './conditions';
import { cfvoValue, forEachRuleCell, mean, numbersIn, stdDevP } from './stats';
import { dataBarFor, iconFor, scaleColor, type CfBar } from './visuals';

/** What conditional formatting needs from the workbook around a sheet. */
export interface CfContext {
  /**
   * Works out a rule's formula, written for cell `base`, at cell `at`, as
   * `Engine.evaluate` does.
   */
  evaluate: (formula: string, at: CellRef, base: CellRef) => FormulaResult;
  /** Today's serial number, for A Date Occurring. */
  today: number;
  dateSystem?: DateSystem;
  /** The workbook theme's colours, for bars and scales in theme colours. */
  theme?: ThemeColors;
}

/** What the rules that apply to a cell do to it. */
export interface CfLook {
  /** Their formats merged, the first rule's winning where they clash; a colour scale's fill. */
  format?: DiffFormat;
  bar?: CfBar;
  icon?: CfIcon;
  /** Show Bar Only or Show Icon Only: the cell's value isn't drawn. */
  hideValue?: boolean;
}

type Hit =
  | false
  | { format?: DiffFormat }
  | { fill: string }
  | { bar: CfBar; hideValue: boolean }
  | { icon: CfIcon | null; hideValue: boolean };

type Test = (value: CellValue, row: number, col: number) => Hit;

const LITERAL_NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
const LITERAL_TEXT = /^"((?:[^"]|"")*)"$/;

/** A formula that is only a number or text, read without the engine. */
function literal(formula: string): CellValue | undefined {
  const text = formula.trim().replace(/^=/, '');
  if (LITERAL_NUMBER.test(text)) return Number(text);
  const quoted = LITERAL_TEXT.exec(text);
  return quoted ? (quoted[1] ?? '').replace(/""/g, '"') : undefined;
}

function lazy<T>(make: () => T): () => T {
  let made = false;
  let value: T;
  return () => {
    if (!made) {
      value = make();
      made = true;
    }
    return value;
  };
}

function prepare(sheet: Sheet, rule: CfRule, ctx: CfContext): Test {
  const bounds = boundsOf(rule.ranges);
  const base: CellRef = { row: bounds?.top ?? 0, col: bounds?.left ?? 0 };
  const at = (row: number, col: number): CellRef => ({ row, col });
  const operand = (formula: string | undefined) => {
    if (formula === undefined) return () => null;
    const fixed = literal(formula);
    return fixed !== undefined
      ? () => fixed
      : (row: number, col: number) => firstValue(ctx.evaluate(formula, at(row, col), base));
  };
  const formulaNumber = (text: string): number | undefined => {
    const value = firstValue(ctx.evaluate(text, base, base));
    return typeof value === 'number' ? value : undefined;
  };
  const numbers = lazy(() => numbersIn(sheet, rule.ranges));
  const rgb = (color: Color) => resolveColor(color, ctx.theme);
  const formatted = { format: rule.format };

  switch (rule.type) {
    case 'cellIs': {
      const a = operand(rule.formula1);
      const b = operand(rule.formula2);
      return (value, row, col) =>
        compareCell(rule.operator, value, a(row, col), b(row, col)) && formatted;
    }
    case 'expression':
      return (_, row, col) =>
        isTruthy(firstValue(ctx.evaluate(rule.formula, at(row, col), base))) && formatted;
    case 'containsText':
    case 'notContainsText':
    case 'beginsWith':
    case 'endsWith': {
      const find = rule.text.startsWith('=') ? operand(rule.text.slice(1)) : () => rule.text;
      return (value, row, col) => matchText(rule.type, value, find(row, col)) && formatted;
    }
    case 'containsBlanks':
    case 'notContainsBlanks': {
      const want = rule.type === 'containsBlanks';
      return (value) => isBlankText(value) === want && formatted;
    }
    case 'containsErrors':
    case 'notContainsErrors': {
      const want = rule.type === 'containsErrors';
      return (value) => (isBlankText(value) === undefined) === want && formatted;
    }
    case 'timePeriod':
      return (value) => inTimePeriod(rule.period, value, ctx.today, ctx.dateSystem) && formatted;
    case 'duplicateValues':
    case 'uniqueValues': {
      const counts = lazy(() => {
        const map = new Map<string, number>();
        forEachRuleCell(sheet, rule.ranges, (value) => {
          const key = duplicateKey(value);
          if (key !== undefined) map.set(key, (map.get(key) ?? 0) + 1);
        });
        return map;
      });
      const want = rule.type === 'duplicateValues';
      return (value) => {
        const key = duplicateKey(value);
        return key !== undefined && (counts().get(key) ?? 0) > 1 === want && formatted;
      };
    }
    case 'top10': {
      const cutoff = lazy(() => {
        const sorted = numbers();
        if (!sorted.length || rule.rank < 1) return undefined;
        const count = rule.percent
          ? Math.max(1, Math.floor((sorted.length * rule.rank) / 100))
          : Math.min(rule.rank, sorted.length);
        return rule.bottom ? sorted[count - 1] : sorted[sorted.length - count];
      });
      return (value) => {
        const limit = cutoff();
        if (typeof value !== 'number' || limit === undefined) return false;
        return (rule.bottom ? value <= limit : value >= limit) && formatted;
      };
    }
    case 'aboveAverage': {
      const line = lazy(() => {
        const sorted = numbers();
        if (!sorted.length) return undefined;
        const shift = rule.stdDev ? rule.stdDev * stdDevP(sorted) : 0;
        return mean(sorted) + (rule.below ? -shift : shift);
      });
      return (value) => {
        const limit = line();
        if (typeof value !== 'number' || limit === undefined) return false;
        const pass = rule.below
          ? value < limit || (rule.equal && value === limit)
          : value > limit || (rule.equal && value === limit);
        return pass && formatted;
      };
    }
    case 'dataBar': {
      const bar = rule.dataBar;
      const ends = lazy(() => {
        const sorted = numbers();
        const low = cfvoValue(bar.min, sorted, formulaNumber);
        const high = cfvoValue(bar.max, sorted, formulaNumber);
        return low === undefined || high === undefined ? undefined : { low, high };
      });
      return (value) => {
        const scale = typeof value === 'number' ? ends() : undefined;
        if (typeof value !== 'number' || !scale) return false;
        return {
          bar: dataBarFor(bar, value, scale.low, scale.high, rgb),
          hideValue: !bar.showValue,
        };
      };
    }
    case 'colorScale': {
      const stops = lazy(() => {
        const sorted = numbers();
        const worked = rule.colorScale.stops.map((stop) => ({
          value: cfvoValue(stop.cfvo, sorted, formulaNumber),
          color: rgb(stop.color),
        }));
        return worked.every((stop) => stop.value !== undefined)
          ? (worked as { value: number; color: string }[])
          : undefined;
      });
      return (value) => {
        const scale = typeof value === 'number' ? stops() : undefined;
        if (typeof value !== 'number' || !scale) return false;
        return { fill: scaleColor(scale, value) };
      };
    }
    case 'iconSet': {
      const set = rule.iconSet;
      const thresholds = lazy(() =>
        set.thresholds.map((cfvo) => cfvoValue(cfvo, numbers(), formulaNumber)),
      );
      return (value) => {
        if (typeof value !== 'number') return false;
        const icon = iconFor(set, value, thresholds());
        return icon !== undefined && { icon, hideValue: !set.showValue };
      };
    }
  }
}

/** The look a cell gets from the rules that apply to it, or undefined when none do. */
export type CfLookup = (row: number, col: number) => CfLook | undefined;

/**
 * Conditional formatting for a sheet's cells as they stand. Figures the
 * rules compare cells with (averages, ranks, a bar's ends) are worked out
 * once, when first needed: make a new one whenever the sheet's values or
 * rules change.
 *
 * Rules are tried in priority order. Formats of every rule that applies
 * are combined, the higher rule's winning property by property; a rule
 * with Stop If True that applies ends the search. Only the first data
 * bar and the first icon set to apply show.
 */
export function createCfEvaluator(sheet: Sheet, ctx: CfContext): CfLookup {
  const rules = sheet.conditionalFormats ?? [];
  const tests: (Test | undefined)[] = [];
  return (row, col) => {
    let look: CfLook | undefined;
    let iconTaken = false;
    const value = getValue(sheet, row, col);
    for (const [i, rule] of rules.entries()) {
      if (!rangesContain(rule.ranges, row, col)) continue;
      const test = (tests[i] ??= prepare(sheet, rule, ctx));
      const hit = test(value, row, col);
      if (!hit) continue;
      look ??= {};
      if ('fill' in hit) {
        if (!look.format?.fill)
          look.format = { ...look.format, fill: { pattern: 'solid', color: hit.fill } };
      } else if ('bar' in hit) {
        if (!look.bar) {
          look.bar = hit.bar;
          if (hit.hideValue) look.hideValue = true;
        }
      } else if ('icon' in hit) {
        if (!iconTaken) {
          iconTaken = true;
          if (hit.icon) look.icon = hit.icon;
          if (hit.hideValue) look.hideValue = true;
        }
      } else if (hit.format) {
        look.format = { ...hit.format, ...look.format };
      }
      if (rule.stopIfTrue && usesFormat(rule)) break;
    }
    return look;
  };
}
