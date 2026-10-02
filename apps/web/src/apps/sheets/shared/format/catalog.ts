import { compiledFormat, type FormatSection, type FormatToken } from './formatCode';

/**
 * Excel's built-in formats by numFmtId, as en-US Excel shows them. An .xlsx
 * file names these by id alone; ids from 164 are the workbook's own.
 */
export const BUILTIN_FORMATS: Readonly<Record<number, string>> = {
  0: 'General',
  1: '0',
  2: '0.00',
  3: '#,##0',
  4: '#,##0.00',
  5: '"$"#,##0_);\\("$"#,##0\\)',
  6: '"$"#,##0_);[Red]\\("$"#,##0\\)',
  7: '"$"#,##0.00_);\\("$"#,##0.00\\)',
  8: '"$"#,##0.00_);[Red]\\("$"#,##0.00\\)',
  9: '0%',
  10: '0.00%',
  11: '0.00E+00',
  12: '# ?/?',
  13: '# ??/??',
  14: 'm/d/yyyy',
  15: 'd-mmm-yy',
  16: 'd-mmm',
  17: 'mmm-yy',
  18: 'h:mm AM/PM',
  19: 'h:mm:ss AM/PM',
  20: 'h:mm',
  21: 'h:mm:ss',
  22: 'm/d/yyyy h:mm',
  37: '#,##0_);(#,##0)',
  38: '#,##0_);[Red](#,##0)',
  39: '#,##0.00_);(#,##0.00)',
  40: '#,##0.00_);[Red](#,##0.00)',
  41: '_(* #,##0_);_(* \\(#,##0\\);_(* "-"_);_(@_)',
  42: '_("$"* #,##0_);_("$"* \\(#,##0\\);_("$"* "-"_);_(@_)',
  43: '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)',
  44: '_("$"* #,##0.00_);_("$"* \\(#,##0.00\\);_("$"* "-"??_);_(@_)',
  45: 'mm:ss',
  46: '[h]:mm:ss',
  47: 'mmss.0',
  48: '##0.0E+0',
  49: '@',
};

/** The first numFmtId a workbook's own formats take. */
export const FIRST_CUSTOM_FORMAT_ID = 164;

// Ids other locales use, which en-US Excel shows as these built-ins.
const BUILTIN_ALIASES: Readonly<Record<number, number>> = {
  23: 0,
  24: 0,
  25: 0,
  26: 0,
  27: 14,
  28: 14,
  29: 14,
  30: 14,
  31: 14,
  32: 21,
  33: 21,
  34: 21,
  35: 21,
  36: 14,
  50: 14,
  51: 14,
  52: 14,
  53: 14,
  54: 14,
  55: 14,
  56: 14,
  57: 14,
  58: 14,
  59: 1,
  60: 2,
  61: 3,
  62: 4,
  67: 9,
  68: 10,
  69: 12,
  70: 13,
  71: 14,
  72: 14,
  73: 15,
  74: 16,
  75: 17,
  76: 20,
  77: 21,
  78: 22,
  79: 45,
  80: 46,
  81: 47,
  82: 0,
};

/** The code of a built-in numFmtId, or undefined for a workbook's own id. */
export function builtinFormatCode(id: number): string | undefined {
  return BUILTIN_FORMATS[id] ?? BUILTIN_FORMATS[BUILTIN_ALIASES[id] ?? -1];
}

const BUILTIN_IDS = new Map(Object.entries(BUILTIN_FORMATS).map(([id, code]) => [code, +id]));

/** The built-in numFmtId of a code written exactly as Excel writes it. */
export function builtinFormatId(code: string): number | undefined {
  return BUILTIN_IDS.get(code) ?? (code === '' ? 0 : undefined);
}

export type FormatCategory =
  | 'general'
  | 'number'
  | 'currency'
  | 'accounting'
  | 'date'
  | 'time'
  | 'percentage'
  | 'fraction'
  | 'scientific'
  | 'text'
  | 'special'
  | 'custom';

/** The Category list of Format Cells, in Excel's order. */
export const FORMAT_CATEGORIES: readonly { id: FormatCategory; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'number', label: 'Number' },
  { id: 'currency', label: 'Currency' },
  { id: 'accounting', label: 'Accounting' },
  { id: 'date', label: 'Date' },
  { id: 'time', label: 'Time' },
  { id: 'percentage', label: 'Percentage' },
  { id: 'fraction', label: 'Fraction' },
  { id: 'scientific', label: 'Scientific' },
  { id: 'text', label: 'Text' },
  { id: 'special', label: 'Special' },
  { id: 'custom', label: 'Custom' },
];

/**
 * Negative number styles of the Number and Currency categories: minus sign,
 * red, parentheses, red parentheses. The dialog shows each through
 * formatValue(-1234.1, …) for its sample.
 */
export type NegativeStyle = 0 | 1 | 2 | 3;

export const NEGATIVE_STYLES: readonly NegativeStyle[] = [0, 1, 2, 3];

/** Currency symbols the Symbol list offers, with the code each adds. */
export const CURRENCY_SYMBOLS: readonly { label: string; code: string }[] = [
  { label: 'None', code: '' },
  { label: '$', code: '$' },
  { label: '€ Euro (€ 123)', code: '[$€-x-euro2] ' },
  { label: '£ English (United Kingdom)', code: '[$£-809]' },
  { label: '¥ Japanese', code: '[$¥-411]' },
  { label: '¥ Chinese (Simplified, China)', code: '[$¥-804]' },
  { label: '₹ English (India)', code: '[$₹-4009] ' },
];

/** The most decimal places the Format Cells spinners allow. */
export const MAX_DECIMALS = 30;

export type FormatChoice =
  | { category: 'general' }
  | { category: 'number'; decimals: number; thousands: boolean; negative: NegativeStyle }
  | { category: 'currency'; decimals: number; symbol: string; negative: NegativeStyle }
  | { category: 'accounting'; decimals: number; symbol: string }
  | { category: 'percentage'; decimals: number }
  | { category: 'scientific'; decimals: number }
  | { category: 'text' }
  | { category: 'date' | 'time' | 'fraction' | 'special' | 'custom'; code: string };

/** 3/14/2012 1:30:55.2 PM, the moment the Date and Time samples show. */
export const DATE_SAMPLE = 40982 + 48655.2 / 86400;

/** The Type lists of Date, Time, Fraction and Special, as codes Excel writes. */
export const FORMAT_TYPES: Readonly<
  Record<'date' | 'time' | 'fraction' | 'special', readonly { code: string; label: string }[]>
> = {
  date: [
    { code: 'm/d/yyyy', label: '*3/14/2012' },
    { code: '[$-F800]dddd, mmmm dd, yyyy', label: '*Wednesday, March 14, 2012' },
    { code: 'm/d;@', label: '3/14' },
    { code: 'm/d/yy;@', label: '3/14/12' },
    { code: 'mm/dd/yy;@', label: '03/14/12' },
    { code: '[$-409]d-mmm;@', label: '14-Mar' },
    { code: '[$-409]d-mmm-yy;@', label: '14-Mar-12' },
    { code: '[$-409]dd-mmm-yy;@', label: '14-Mar-12' },
    { code: '[$-409]mmm-yy;@', label: 'Mar-12' },
    { code: '[$-409]mmmm-yy;@', label: 'March-12' },
    { code: '[$-409]mmmm d, yyyy;@', label: 'March 14, 2012' },
    { code: '[$-409]m/d/yy h:mm AM/PM;@', label: '3/14/12 1:30 PM' },
    { code: 'm/d/yy h:mm;@', label: '3/14/12 13:30' },
    { code: '[$-409]mmmmm;@', label: 'M' },
    { code: '[$-409]mmmmm-yy;@', label: 'M-12' },
    { code: 'm/d/yyyy;@', label: '3/14/2012' },
    { code: '[$-409]d-mmm-yyyy;@', label: '14-Mar-2012' },
  ],
  time: [
    { code: '[$-F400]h:mm:ss AM/PM', label: '*1:30:55 PM' },
    { code: 'h:mm;@', label: '13:30' },
    { code: '[$-409]h:mm AM/PM;@', label: '1:30 PM' },
    { code: 'h:mm:ss;@', label: '13:30:55' },
    { code: '[$-409]h:mm:ss AM/PM;@', label: '1:30:55 PM' },
    { code: 'mm:ss.0;@', label: '30:55.2' },
    { code: '[h]:mm:ss;@', label: '37:30:55' },
    { code: '[$-409]m/d/yy h:mm AM/PM;@', label: '3/14/12 1:30 PM' },
    { code: 'm/d/yy h:mm;@', label: '3/14/12 13:30' },
  ],
  fraction: [
    { code: '# ?/?', label: 'Up to one digit (1/4)' },
    { code: '# ??/??', label: 'Up to two digits (21/25)' },
    { code: '# ???/???', label: 'Up to three digits (312/943)' },
    { code: '# ?/2', label: 'As halves (1/2)' },
    { code: '# ?/4', label: 'As quarters (2/4)' },
    { code: '# ?/8', label: 'As eighths (4/8)' },
    { code: '# ??/16', label: 'As sixteenths (8/16)' },
    { code: '# ?/10', label: 'As tenths (3/10)' },
    { code: '# ??/100', label: 'As hundredths (30/100)' },
  ],
  special: [
    { code: '00000', label: 'Zip Code' },
    { code: '00000-0000', label: 'Zip Code + 4' },
    { code: '[<=9999999]###-####;(###) ###-####', label: 'Phone Number' },
    { code: '000-00-0000', label: 'Social Security Number' },
  ],
};

/** The Custom category's list before a workbook adds its own. */
export const CUSTOM_FORMATS: readonly string[] = [
  'General',
  '0',
  '0.00',
  '#,##0',
  '#,##0.00',
  '#,##0_);(#,##0)',
  '#,##0_);[Red](#,##0)',
  '#,##0.00_);(#,##0.00)',
  '#,##0.00_);[Red](#,##0.00)',
  '$#,##0_);($#,##0)',
  '$#,##0_);[Red]($#,##0)',
  '$#,##0.00_);($#,##0.00)',
  '$#,##0.00_);[Red]($#,##0.00)',
  '0%',
  '0.00%',
  '0.00E+00',
  '##0.0E+0',
  '# ?/?',
  '# ??/??',
  'm/d/yyyy',
  'd-mmm-yy',
  'd-mmm',
  'mmm-yy',
  'h:mm AM/PM',
  'h:mm:ss AM/PM',
  'h:mm',
  'h:mm:ss',
  'm/d/yyyy h:mm',
  'mm:ss',
  'mm:ss.0',
  '@',
  '[h]:mm:ss',
  '_($* #,##0_);_($* (#,##0);_($* "-"_);_(@_)',
  '_(* #,##0_);_(* (#,##0);_(* "-"_);_(@_)',
  '_($* #,##0.00_);_($* (#,##0.00);_($* "-"??_);_(@_)',
  '_(* #,##0.00_);_(* (#,##0.00);_(* "-"??_);_(@_)',
];

const decimalsOf = (count: number) => (count > 0 ? '.' + '0'.repeat(count) : '');

function signed(base: string, negative: NegativeStyle): string {
  switch (negative) {
    case 0:
      return base;
    case 1:
      return `${base};[Red]${base}`;
    case 2:
      return `${base}_);(${base})`;
    case 3:
      return `${base}_);[Red](${base})`;
  }
}

/** The Accounting format with `symbol` (a code from CURRENCY_SYMBOLS). */
export function accountingFormat(decimals = 2, symbol = '$'): string {
  const number = '#,##0' + decimalsOf(decimals);
  const zero = '"-"' + '?'.repeat(decimals);
  const lead = `_(${symbol}* `;
  return `${lead}${number}_);${lead}(${number});${lead}${zero}_);_(@_)`;
}

/** The code the Format Cells choices make. */
export function buildFormat(choice: FormatChoice): string {
  switch (choice.category) {
    case 'general':
      return 'General';
    case 'number':
      return signed(
        (choice.thousands ? '#,##0' : '0') + decimalsOf(choice.decimals),
        choice.negative,
      );
    case 'currency':
      return signed(choice.symbol + '#,##0' + decimalsOf(choice.decimals), choice.negative);
    case 'accounting':
      return accountingFormat(choice.decimals, choice.symbol);
    case 'percentage':
      return '0' + decimalsOf(choice.decimals) + '%';
    case 'scientific':
      return '0' + decimalsOf(choice.decimals) + 'E+00';
    case 'text':
      return '@';
    default:
      return choice.code;
  }
}

function tokenKey(token: FormatToken): string {
  switch (token.kind) {
    case 'literal':
      return JSON.stringify(token.text);
    case 'pad':
      return '_' + token.char;
    case 'fill':
      return '*' + token.char;
    case 'text':
      return '@';
    case 'general':
      return 'G';
    case 'digit':
      return token.char;
    case 'point':
      return '.';
    case 'group':
      return ',';
    case 'scale':
      return "'";
    case 'percent':
      return '%';
    case 'exponent':
      return token.plus ? 'E+' : 'E-';
    case 'slash':
      return '/';
    case 'denominator':
      return token.text;
    case 'date':
      return `{${token.part}}`;
    case 'ampm':
      return `{${token.am}/${token.pm}}`;
    case 'elapsed':
      return `[${token.unit.repeat(token.width)}]`;
    case 'subsecond':
      return '.' + '0'.repeat(token.digits);
  }
}

function sectionKey(section: FormatSection): string {
  const head =
    (section.color ? `[${section.color}]` : '') +
    (section.condition ? `[${section.condition.op}${section.condition.value}]` : '');
  const keys: string[] = [];
  let literal = '';
  for (const token of section.tokens) {
    // Adjacent literals read the same however they were quoted or escaped.
    if (token.kind === 'literal') {
      literal += token.text;
      continue;
    }
    if (literal) keys.push(JSON.stringify(literal));
    literal = '';
    keys.push(tokenKey(token));
  }
  if (literal) keys.push(JSON.stringify(literal));
  return head + keys.join(' ');
}

/**
 * A code in a form that is the same for codes that show the same way:
 * `"$"0`, `\$0` and `$0` agree, as do `[Red]` and `[Color3]`, and a
 * locale tag or a trailing `;@` changes nothing. Undefined for a code
 * Excel refuses.
 */
export function canonicalFormat(code: string): string | undefined {
  const compiled = compiledFormat(code);
  if (!compiled) return undefined;
  const keys = compiled.sections.map(sectionKey);
  if (compiled.text && keys.length > 1 && keys.at(-1) === '@') keys.pop();
  return keys.join(';');
}

let listed: Map<string, FormatChoice> | undefined;

// General, Text and the Type lists, by canonical code; the first listed wins.
function listedFormats(): Map<string, FormatChoice> {
  if (listed) return listed;
  const map = new Map<string, FormatChoice>();
  const add = (choice: FormatChoice) => {
    const key = canonicalFormat(buildFormat(choice));
    if (key !== undefined && !map.has(key)) map.set(key, choice);
  };
  add({ category: 'general' });
  add({ category: 'text' });
  for (const category of ['date', 'time', 'fraction', 'special'] as const) {
    for (const { code } of FORMAT_TYPES[category]) add({ category, code });
  }
  listed = map;
  return map;
}

// The choices with this many decimal places that could have made a code.
function* withDecimals(decimals: number): Generator<FormatChoice> {
  for (const negative of NEGATIVE_STYLES) {
    for (const thousands of [false, true]) {
      yield { category: 'number', decimals, thousands, negative };
    }
    for (const { code } of CURRENCY_SYMBOLS) {
      if (code) yield { category: 'currency', decimals, symbol: code, negative };
    }
  }
  for (const { code } of CURRENCY_SYMBOLS) yield { category: 'accounting', decimals, symbol: code };
  yield { category: 'percentage', decimals };
  yield { category: 'scientific', decimals };
}

/**
 * The Format Cells category and choices a code shows as, so the dialog opens
 * on them; Custom when no category makes the code.
 */
export function detectFormat(code: string): FormatChoice {
  const custom: FormatChoice = { category: 'custom', code };
  const compiled = compiledFormat(code);
  const key = canonicalFormat(code);
  if (!compiled || key === undefined) return custom;
  const fromList = listedFormats().get(key);
  if (fromList) return fromList;
  const decimals =
    compiled.numbers[0]?.tokens.filter((token) => token.kind === 'digit' && token.role === 'dec')
      .length ?? 0;
  if (decimals > MAX_DECIMALS) return custom;
  for (const choice of withDecimals(decimals)) {
    if (canonicalFormat(buildFormat(choice)) === key) return choice;
  }
  return custom;
}
