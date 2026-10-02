import { accountingFormat, detectFormat, FORMAT_CATEGORIES } from '../../shared/format/catalog';
import { compiledFormat } from '../../shared/format/formatCode';
import { NUMBER_FORMAT_MENU } from '../../shared/format/numberGroup';

/** The fonts the font box lists, Excel's usual ones. */
export const FONT_NAMES: readonly string[] = [
  'Aptos',
  'Aptos Narrow',
  'Arial',
  'Arial Black',
  'Calibri',
  'Calibri Light',
  'Cambria',
  'Candara',
  'Consolas',
  'Constantia',
  'Corbel',
  'Courier New',
  'Georgia',
  'Segoe UI',
  'Tahoma',
  'Times New Roman',
  'Trebuchet MS',
  'Verdana',
];

/** The theme's fonts, which Excel lists first. */
export const THEME_FONTS: readonly [name: string, hint: string][] = [
  ['Calibri Light', '(Headings)'],
  ['Calibri', '(Body)'],
];

/** The font a name being typed in the font box completes to. */
export function completeFont(text: string): string | undefined {
  if (!text) return undefined;
  const lower = text.toLowerCase();
  return FONT_NAMES.find((name) => name.toLowerCase().startsWith(lower));
}

/** The Number Format box's name for a code: its Format Cells category. */
export function formatCategoryLabel(code: string): string {
  const { category } = detectFormat(code);
  return FORMAT_CATEGORIES.find((each) => each.id === category)?.label ?? 'Custom';
}

/**
 * The code text typed into the Number Format box stands for: a choice's
 * name, or else the text as a code when it is one; null when neither.
 */
export function typedFormat(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const entry = NUMBER_FORMAT_MENU.find(
    (each) => each.label.toLowerCase() === trimmed.toLowerCase(),
  );
  if (entry) return entry.code;
  return compiledFormat(trimmed) ? trimmed : null;
}

/** Accounting Number Format's menu of currencies, with the code each makes. */
export const CURRENCIES: readonly [label: string, code: string][] = [
  ['$ English (United States)', accountingFormat(2, '$')],
  ['£ English (United Kingdom)', accountingFormat(2, '[$£-809]')],
  ['€ Euro (€ 123)', accountingFormat(2, '[$€-x-euro2] ')],
  ['¥ Chinese (PRC)', accountingFormat(2, '[$¥-804]')],
  ['CHF French (Switzerland)', accountingFormat(2, '[$CHF-100C] ')],
];
