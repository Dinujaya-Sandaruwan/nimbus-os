import { formatValue } from '../../../shared/format/numberFormat';
import { parseInput } from '../../../shared/format/parseInput';
import type {
  DataValidation,
  ValidationErrorStyle,
  ValidationOperator,
  ValidationType,
} from '../../../shared/model/validation';

/**
 * The Data Validation dialog's boxes: what each is called for a rule type
 * and operator, the text a rule's formulas show as, and the formulas typed
 * text makes, with the complaints Excel raises before OK.
 */

export const TYPE_OPTIONS: readonly (readonly [ValidationType, string])[] = [
  ['any', 'Any value'],
  ['whole', 'Whole number'],
  ['decimal', 'Decimal'],
  ['list', 'List'],
  ['date', 'Date'],
  ['time', 'Time'],
  ['textLength', 'Text length'],
  ['custom', 'Custom'],
];

export const OPERATOR_OPTIONS: readonly (readonly [ValidationOperator, string])[] = [
  ['between', 'between'],
  ['notBetween', 'not between'],
  ['equal', 'equal to'],
  ['notEqual', 'not equal to'],
  ['greaterThan', 'greater than'],
  ['lessThan', 'less than'],
  ['greaterThanOrEqual', 'greater than or equal to'],
  ['lessThanOrEqual', 'less than or equal to'],
];

export const STYLE_OPTIONS: readonly (readonly [ValidationErrorStyle, string])[] = [
  ['stop', 'Stop'],
  ['warning', 'Warning'],
  ['information', 'Information'],
];

/** Whether the rule type compares against bounds picked with the Data operator. */
export const hasOperator = (type: ValidationType) =>
  type !== 'any' && type !== 'list' && type !== 'custom';

const twoBounds = (operator: ValidationOperator) =>
  operator === 'between' || operator === 'notBetween';

/**
 * The labels of the boxes under the Data operator, one or two: Minimum and
 * Maximum for numbers, Start date and End date for dates, and so on; Source
 * for a list and Formula for custom.
 */
export function boxLabels(type: ValidationType, operator: ValidationOperator): string[] {
  if (type === 'any') return [];
  if (type === 'list') return ['Source'];
  if (type === 'custom') return ['Formula'];
  const [low, high, one] =
    type === 'date'
      ? ['Start date', 'End date', 'Date']
      : type === 'time'
        ? ['Start time', 'End time', 'Time']
        : ['Minimum', 'Maximum', type === 'textLength' ? 'Length' : 'Value'];
  if (twoBounds(operator)) return [low, high];
  if (operator === 'equal' || operator === 'notEqual') return [one];
  return operator === 'greaterThan' || operator === 'greaterThanOrEqual' ? [low] : [high];
}

const NUMBER = /^-?\d+(\.\d+)?(E[+-]?\d+)?$/i;

/** The text a rule formula shows as in its box: dates and times as typed, lists unquoted. */
export function boxText(formula: string | undefined, type: ValidationType): string {
  if (formula === undefined || formula === '') return '';
  if (type === 'list') {
    const quoted = /^"((?:[^"]|"")*)"$/.exec(formula);
    return quoted ? (quoted[1] ?? '').replace(/""/g, '"') : `=${formula}`;
  }
  if (NUMBER.test(formula)) {
    const value = Number(formula);
    if (type === 'date') return formatValue(value, 'm/d/yyyy').text;
    if (type === 'time') return formatValue(value, 'h:mm:ss AM/PM').text;
    return formula;
  }
  return `=${formula}`;
}

const quote = (text: string) => `"${text.replace(/"/g, '""')}"`;

/** What typed box text holds: a formula (without its `=`) and, for a constant, its value. */
function readBox(text: string, type: ValidationType): { formula: string; value?: unknown } {
  const trimmed = text.trim();
  if (trimmed.startsWith('=')) return { formula: trimmed.slice(1) };
  if (type === 'list') return { formula: quote(trimmed) };
  const parsed = parseInput(trimmed);
  if ('formula' in parsed) return { formula: parsed.formula.slice(1) };
  const { value } = parsed;
  if (typeof value === 'number') return { formula: String(value), value };
  if (typeof value === 'boolean') return { formula: value ? 'TRUE' : 'FALSE', value };
  return { formula: quote(trimmed), value };
}

function constantProblem(value: unknown, type: ValidationType, label: string): string | undefined {
  const integer = typeof value === 'number' && Number.isInteger(value);
  switch (type) {
    case 'whole':
      return integer ? undefined : `The ${label} must be a whole number.`;
    case 'textLength':
      return integer && value >= 0 ? undefined : `The ${label} must be a whole number.`;
    case 'decimal':
      return typeof value === 'number' ? undefined : `The ${label} must be a number.`;
    case 'date':
      return typeof value === 'number' && value >= 0 ? undefined : `The ${label} must be a date.`;
    case 'time':
      return typeof value === 'number' && value >= 0 ? undefined : `The ${label} must be a time.`;
    default:
      return undefined;
  }
}

/**
 * The rule the dialog's Settings make from `draft` and the typed boxes, or
 * the complaint Excel shows instead of closing: an empty box, a constant of
 * the wrong kind, or bounds the wrong way round.
 */
export function ruleFromBoxes(
  draft: DataValidation,
  boxes: readonly [string, string],
): { rule: DataValidation } | { problem: string } {
  const { type, operator } = draft;
  const labels = boxLabels(type, operator);
  if (labels.length === 0) {
    const { formula2: _formula2, ...rest } = draft;
    return { rule: { ...rest, formula1: '' } };
  }
  const read: { formula: string; value?: unknown }[] = [];
  for (const [i, label] of labels.entries()) {
    const text = boxes[i] ?? '';
    if (text.trim() === '') return { problem: `You must enter a value in the ${label} box.` };
    const box = readBox(text, type);
    if ('value' in box) {
      const problem = constantProblem(box.value, type, label);
      if (problem) return { problem };
    }
    read.push(box);
  }
  const [low, high] = read;
  if (
    low &&
    high &&
    typeof low.value === 'number' &&
    typeof high.value === 'number' &&
    high.value < low.value
  ) {
    return {
      problem: `The ${labels[1] ?? ''} must be greater than or equal to the ${labels[0] ?? ''}.`,
    };
  }
  const { formula2: _formula2, ...rest } = draft;
  return {
    rule: {
      ...rest,
      formula1: low?.formula ?? '',
      ...(high ? { formula2: high.formula } : {}),
    },
  };
}

/** Whether two rules check the same thing, as Apply to all other cells compares them. */
export function sameSettings(a: DataValidation, b: DataValidation): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  keys.delete('ranges');
  return [...keys].every(
    (key) => a[key as keyof DataValidation] === b[key as keyof DataValidation],
  );
}

/**
 * Whether OK keeps a rule on the cells: Any value with no input message to
 * show is no rule at all, as after Clear All.
 */
export function keepsRule(rule: DataValidation): boolean {
  if (rule.type !== 'any') return true;
  return rule.showInputMessage && (Boolean(rule.promptTitle) || Boolean(rule.prompt));
}
