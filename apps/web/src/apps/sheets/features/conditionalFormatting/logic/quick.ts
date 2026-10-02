import type { RangeRef } from '../../../shared/model/address';
import type { CfRule, DiffFormat, TimePeriod } from '../../../shared/model/conditionalFormat';

import { inputToFormula } from './rules';

/**
 * The Highlight Cells Rules and Top/Bottom Rules menus' quick dialogs:
 * what each asks, and the rule its answers make.
 */

export type QuickKind =
  | 'greaterThan'
  | 'lessThan'
  | 'between'
  | 'equal'
  | 'textContains'
  | 'dateOccurring'
  | 'duplicateValues'
  | 'top'
  | 'topPercent'
  | 'bottom'
  | 'bottomPercent'
  | 'aboveAverage'
  | 'belowAverage';

export interface QuickAnswers {
  /** The first box: a value, text, or `=` and a formula. */
  a: string;
  /** Between's second box. */
  b: string;
  period: TimePeriod;
  /** Duplicate Values' drop-down set to Unique. */
  unique: boolean;
  /** Top/Bottom's count, or percent. */
  rank: number;
}

export const QUICK_DIALOGS: Record<QuickKind, { title: string; prompt: string }> = {
  greaterThan: { title: 'Greater Than', prompt: 'Format cells that are GREATER THAN:' },
  lessThan: { title: 'Less Than', prompt: 'Format cells that are LESS THAN:' },
  between: { title: 'Between', prompt: 'Format cells that are BETWEEN:' },
  equal: { title: 'Equal To', prompt: 'Format cells that are EQUAL TO:' },
  textContains: { title: 'Text That Contains', prompt: 'Format cells that contain the text:' },
  dateOccurring: {
    title: 'A Date Occurring',
    prompt: 'Format cells that contain a date occurring:',
  },
  duplicateValues: { title: 'Duplicate Values', prompt: 'Format cells that contain:' },
  top: { title: 'Top 10 Items', prompt: 'Format cells that rank in the TOP:' },
  topPercent: { title: 'Top 10%', prompt: 'Format cells that rank in the TOP:' },
  bottom: { title: 'Bottom 10 Items', prompt: 'Format cells that rank in the BOTTOM:' },
  bottomPercent: { title: 'Bottom 10%', prompt: 'Format cells that rank in the BOTTOM:' },
  aboveAverage: { title: 'Above Average', prompt: 'Format cells that are ABOVE AVERAGE:' },
  belowAverage: { title: 'Below Average', prompt: 'Format cells that are BELOW AVERAGE:' },
};

/** The rule a quick dialog's answers make, or undefined while a box it needs is empty. */
export function quickRule(
  kind: QuickKind,
  answers: QuickAnswers,
  ranges: RangeRef[],
  format: DiffFormat,
): CfRule | undefined {
  const base = { ranges, stopIfTrue: false, format };
  const filled = answers.a.trim() !== '';
  switch (kind) {
    case 'greaterThan':
    case 'lessThan':
    case 'equal':
      return filled
        ? { ...base, type: 'cellIs', operator: kind, formula1: inputToFormula(answers.a) }
        : undefined;
    case 'between':
      return filled && answers.b.trim() !== ''
        ? {
            ...base,
            type: 'cellIs',
            operator: 'between',
            formula1: inputToFormula(answers.a),
            formula2: inputToFormula(answers.b),
          }
        : undefined;
    case 'textContains':
      return filled ? { ...base, type: 'containsText', text: answers.a } : undefined;
    case 'dateOccurring':
      return { ...base, type: 'timePeriod', period: answers.period };
    case 'duplicateValues':
      return { ...base, type: answers.unique ? 'uniqueValues' : 'duplicateValues' };
    case 'top':
    case 'topPercent':
    case 'bottom':
    case 'bottomPercent':
      return {
        ...base,
        type: 'top10',
        rank: answers.rank,
        bottom: kind.startsWith('bottom'),
        percent: kind.endsWith('Percent'),
      };
    case 'aboveAverage':
    case 'belowAverage':
      return {
        ...base,
        type: 'aboveAverage',
        below: kind === 'belowAverage',
        equal: false,
        stdDev: 0,
      };
  }
}
