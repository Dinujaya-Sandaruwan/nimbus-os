import { type CellValue, isCellError } from '../model/values';
import type { DateSystem } from './dates';
import {
  type CompiledFormat,
  type Condition,
  compiledFormat,
  compileFormat,
  type FormatSection,
} from './formatCode';
import { renderDate } from './formatDate';
import { type FormattedValue, TextBuilder } from './formattedText';
import { renderNumber } from './formatNumber';
import { formatGeneral } from './generalFormat';

export interface FormatOptions {
  /** The workbook's date system; 1900 unless the workbook says 1904. */
  dateSystem?: DateSystem;
  /**
   * Characters the cell has room for (Excel's column width), which General
   * narrows numbers to fit. Without it General gets its usual eleven.
   */
  width?: number;
}

const GENERAL: CompiledFormat = compileFormat('General');

const OVERFLOW: FormattedValue = { text: '#', align: 'right', overflow: true };

function matches(condition: Condition, value: number): boolean {
  switch (condition.op) {
    case '<':
      return value < condition.value;
    case '<=':
      return value <= condition.value;
    case '>':
      return value > condition.value;
    case '>=':
      return value >= condition.value;
    case '=':
      return value === condition.value;
    case '<>':
      return value !== condition.value;
  }
}

/**
 * The section a number shows through, and the number it shows: the negative
 * section shows the number without its minus sign, as does any section of a
 * format with more than one, except a third section reached when neither
 * condition matches. Undefined when no section takes the number.
 */
function chooseSection(
  numbers: FormatSection[],
  value: number,
): { section: FormatSection; shown: number } | undefined {
  const [first, second, third] = numbers;
  if (!first) return undefined;
  if (!second) return { section: first, shown: value };
  if (!first.condition && !second.condition) {
    if (value < 0) return { section: second, shown: -value };
    if (value === 0 && third) return { section: third, shown: 0 };
    return { section: first, shown: value };
  }
  if (matches(first.condition ?? { op: '>=', value: 0 }, value)) {
    return { section: first, shown: Math.abs(value) };
  }
  if (!second.condition || matches(second.condition, value)) {
    return { section: second, shown: Math.abs(value) };
  }
  return third && { section: third, shown: value };
}

function renderGeneral(
  section: FormatSection,
  value: number,
  width: number | undefined,
  out: TextBuilder,
): boolean {
  const alone = section.tokens.length === 1;
  const abs = Math.abs(value) * 100 ** section.percent;
  if (value < 0) out.add('-');
  for (const token of section.tokens) {
    if (token.kind === 'general') {
      const room = alone && width !== undefined ? width - (value < 0 ? 1 : 0) : undefined;
      const text = formatGeneral(abs, room);
      if (text === undefined) return false;
      out.add(text);
    } else if (token.kind === 'literal') out.add(token.text);
    else if (token.kind === 'percent') out.add('%');
    else if (token.kind === 'pad') out.pad(token.char);
    else if (token.kind === 'fill') out.repeat(token.char);
  }
  return true;
}

function formatNumber(
  value: number,
  compiled: CompiledFormat,
  options: FormatOptions,
): FormattedValue {
  const chosen = chooseSection(
    compiled.numbers.length > 0 ? compiled.numbers : GENERAL.numbers,
    value,
  );
  if (!chosen) return OVERFLOW;
  const { section, shown } = chosen;
  const out = new TextBuilder();
  let shownOk = true;
  if (section.kind === 'number') renderNumber(section, shown, out);
  else if (section.kind === 'date')
    shownOk = renderDate(section, shown, options.dateSystem ?? 1900, out);
  else shownOk = renderGeneral(section, shown, options.width, out);
  return shownOk ? out.result('right', section.color) : OVERFLOW;
}

function formatText(value: string, compiled: CompiledFormat): FormattedValue {
  const section = compiled.text;
  if (!section) return { text: value, align: 'left' };
  const out = new TextBuilder();
  for (const token of section.tokens) {
    if (token.kind === 'text') out.add(value);
    else if (token.kind === 'literal') out.add(token.text);
    else if (token.kind === 'pad') out.pad(token.char);
    else if (token.kind === 'fill') out.repeat(token.char);
  }
  return out.result('left', section.color);
}

/**
 * A cell value as a number format code shows it, character for character
 * as Excel does. Numbers go through the format's sections, text through its
 * text section (or as it is), logicals show as TRUE or FALSE and errors as
 * their code. A code Excel would refuse shows as General.
 */
export function formatValue(
  value: CellValue,
  code: string,
  options: FormatOptions = {},
): FormattedValue {
  if (value === null) return { text: '', align: 'left' };
  if (typeof value === 'boolean') return { text: value ? 'TRUE' : 'FALSE', align: 'center' };
  if (isCellError(value)) return { text: value.error, align: 'center' };
  const compiled = compiledFormat(code) ?? GENERAL;
  if (typeof value === 'string') return formatText(value, compiled);
  return formatNumber(value, compiled, options);
}
