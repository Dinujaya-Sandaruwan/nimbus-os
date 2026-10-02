import type { CellValue } from '../model/values';
import { accountingFormat, buildFormat, detectFormat, MAX_DECIMALS } from './catalog';
import { compiledFormat, type FormatToken } from './formatCode';
import { formatGeneral } from './generalFormat';

/** One entry of the Home tab's Number Format list. */
export interface NumberFormatEntry {
  id:
    | 'general'
    | 'number'
    | 'currency'
    | 'accounting'
    | 'shortDate'
    | 'longDate'
    | 'time'
    | 'percentage'
    | 'fraction'
    | 'scientific'
    | 'text';
  label: string;
  code: string;
}

/**
 * The Number Format list, in Excel's order. Each entry shows the active
 * cell's value through its code beneath the label.
 */
export const NUMBER_FORMAT_MENU: readonly NumberFormatEntry[] = [
  { id: 'general', label: 'General', code: 'General' },
  { id: 'number', label: 'Number', code: '0.00' },
  { id: 'currency', label: 'Currency', code: '$#,##0.00' },
  { id: 'accounting', label: 'Accounting', code: accountingFormat(2, '$') },
  { id: 'shortDate', label: 'Short Date', code: 'm/d/yyyy' },
  { id: 'longDate', label: 'Long Date', code: '[$-F800]dddd, mmmm dd, yyyy' },
  { id: 'time', label: 'Time', code: '[$-F400]h:mm:ss AM/PM' },
  { id: 'percentage', label: 'Percentage', code: '0.00%' },
  { id: 'fraction', label: 'Fraction', code: '# ?/?' },
  { id: 'scientific', label: 'Scientific', code: '0.00E+00' },
  { id: 'text', label: 'Text', code: '@' },
];

/** The Accounting Number Format button ($). */
export const ACCOUNTING_STYLE = accountingFormat(2, '$');
/** The Percent Style button (%). */
export const PERCENT_STYLE = '0%';
/** The Comma Style button: Accounting without a currency symbol. */
export const COMMA_STYLE = accountingFormat(2, '');

const clampDecimals = (decimals: number) => Math.min(Math.max(decimals, 0), MAX_DECIMALS);

/** General has no decimals of its own: Excel counts those the value shows. */
function fromGeneral(code: string, delta: 1 | -1, sample: CellValue | undefined): string {
  const shown = typeof sample === 'number' ? (formatGeneral(Math.abs(sample)) ?? '') : '';
  const [mantissa = '', exponent] = shown.split('E');
  const decimals = mantissa.split('.')[1]?.length ?? 0;
  if (decimals + delta < 0) return code;
  const count = clampDecimals(decimals + delta);
  return exponent === undefined
    ? buildFormat({ category: 'number', decimals: count, thousands: false, negative: 0 })
    : buildFormat({ category: 'scientific', decimals: count });
}

/**
 * The code Increase Decimal (+1) or Decrease Decimal (-1) makes: one more
 * or one fewer decimal place in every number section. From General it
 * starts at the places `sample` shows. Date, fraction and text sections,
 * and a code with nothing to change, stay as they are.
 */
export function changeDecimals(code: string, delta: 1 | -1, sample?: CellValue): string {
  const compiled = compiledFormat(code);
  if (
    !compiled ||
    (compiled.numbers.length > 0 && compiled.numbers.every((section) => section.kind === 'general'))
  ) {
    return fromGeneral(code, delta, sample);
  }
  // A category Excel builds is rebuilt, as Excel does.
  const choice = detectFormat(code);
  switch (choice.category) {
    case 'number':
    case 'currency':
    case 'accounting':
    case 'percentage':
    case 'scientific':
      if (choice.decimals + delta < 0 || choice.decimals + delta > MAX_DECIMALS) return code;
      return buildFormat({ ...choice, decimals: choice.decimals + delta });
    default:
      break;
  }
  // [$-F800] and [$-F400] are read as other codes, so offsets don't match.
  if (/\[\$-F[48]00\]/i.test(code)) return code;

  const edits: { start: number; end: number; text: string }[] = [];
  for (const section of compiled.numbers) {
    if (section.kind !== 'number' || section.fraction) continue;
    const digits = section.tokens.filter(
      (token): token is FormatToken & { kind: 'digit' } => token.kind === 'digit',
    );
    const ints = digits.filter((token) => token.role === 'int');
    const decs = digits.filter((token) => token.role === 'dec');
    const lastDec = decs.at(-1);
    const lastInt = ints.at(-1);
    // Accounting's zero section ("-"??) grows and shrinks its ? spaces.
    const spacesOnly =
      !section.tokens.some((token) => token.kind === 'point') &&
      ints.length > 0 &&
      ints.every((token) => token.char === '?');
    if (delta > 0) {
      if (lastDec) edits.push({ start: lastDec.end, end: lastDec.end, text: '0' });
      else if (lastInt && spacesOnly)
        edits.push({ start: lastInt.end, end: lastInt.end, text: '?' });
      else if (lastInt) edits.push({ start: lastInt.end, end: lastInt.end, text: '.0' });
    } else if (lastDec) {
      edits.push({ start: lastDec.start, end: lastDec.end, text: '' });
      const point = section.tokens.find((token) => token.kind === 'point');
      if (decs.length === 1 && point) edits.push({ start: point.start, end: point.end, text: '' });
    } else if (lastInt && spacesOnly && ints.length > 1) {
      edits.push({ start: lastInt.start, end: lastInt.end, text: '' });
    }
  }
  if (edits.length === 0) return code;
  edits.sort((a, b) => b.start - a.start);
  let result = code;
  for (const { start, end, text } of edits)
    result = result.slice(0, start) + text + result.slice(end);
  return result;
}
