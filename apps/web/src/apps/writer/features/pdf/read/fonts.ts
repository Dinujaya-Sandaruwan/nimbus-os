/**
 * A PDF font's PostScript name as the family, weight and slant Writer
 * formats text with: "ABCDEF+TimesNewRomanPS-BoldItalicMT" is Times New
 * Roman, bold and italic.
 */

export interface PdfFont {
  family: string;
  bold: boolean;
  italic: boolean;
}

/** The standard 14 fonts and others named differently in Word. */
const FAMILIES: Record<string, string> = {
  Times: 'Times New Roman',
  TimesRoman: 'Times New Roman',
  TimesNewRoman: 'Times New Roman',
  Helvetica: 'Arial',
  Arial: 'Arial',
  Courier: 'Courier New',
  CourierNew: 'Courier New',
  Symbol: 'Symbol',
  ZapfDingbats: 'Wingdings',
};

const BOLD = /bold|black|heavy|semibold|demi/i;
const ITALIC = /italic|oblique|kursiv/i;

/** "SegoeUI" as "Segoe UI", "CenturyGothic" as "Century Gothic". */
const spaced = (name: string): string =>
  name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .trim();

export function parseFontName(
  postscript: string,
  flags: { bold?: boolean; italic?: boolean } = {},
): PdfFont {
  // Drop a subset's tag and the style after the dash or comma.
  const name = postscript.replace(/^[A-Z]{6}\+/, '');
  const [head = '', ...rest] = name.split(/[-,]/);
  const style = rest.join('-');
  const base = head.replace(/(PSMT|PS|MT)$/, '').replace(/(Bold|Italic|Oblique|Regular)+$/, '');
  const family = FAMILIES[base] ?? spaced(base);
  return {
    family: family || 'Calibri',
    bold: !!flags.bold || BOLD.test(style) || BOLD.test(head.slice(base.length)),
    italic: !!flags.italic || ITALIC.test(style) || ITALIC.test(head.slice(base.length)),
  };
}
