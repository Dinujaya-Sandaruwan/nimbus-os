/** The eight colours a number format names, as `[Red]` or `[Blue]`. */
export const FORMAT_COLOR_NAMES = {
  black: '#000000',
  blue: '#0000FF',
  cyan: '#00FFFF',
  green: '#00FF00',
  magenta: '#FF00FF',
  red: '#FF0000',
  white: '#FFFFFF',
  yellow: '#FFFF00',
} as const;

/**
 * Excel's default 56-colour palette, which `[Color1]` to `[Color56]` index
 * (the indexed colours 8 to 63 of an .xlsx file).
 */
export const LEGACY_PALETTE = [
  '#000000',
  '#FFFFFF',
  '#FF0000',
  '#00FF00',
  '#0000FF',
  '#FFFF00',
  '#FF00FF',
  '#00FFFF',
  '#800000',
  '#008000',
  '#000080',
  '#808000',
  '#800080',
  '#008080',
  '#C0C0C0',
  '#808080',
  '#9999FF',
  '#993366',
  '#FFFFCC',
  '#CCFFFF',
  '#660066',
  '#FF8080',
  '#0066CC',
  '#CCCCFF',
  '#000080',
  '#FF00FF',
  '#FFFF00',
  '#00FFFF',
  '#800080',
  '#800000',
  '#008080',
  '#0000FF',
  '#00CCFF',
  '#CCFFFF',
  '#CCFFCC',
  '#FFFF99',
  '#99CCFF',
  '#FF99CC',
  '#CC99FF',
  '#FFCC99',
  '#3366FF',
  '#33CCCC',
  '#99CC00',
  '#FFCC00',
  '#FF9900',
  '#FF6600',
  '#666699',
  '#969696',
  '#003366',
  '#339966',
  '#003300',
  '#333300',
  '#993300',
  '#993366',
  '#333399',
  '#333333',
] as const;

/**
 * The CSS colour a format's bracketed colour stands for (`Red`, `color10`),
 * or undefined when it isn't one.
 */
export function formatColor(name: string): string | undefined {
  const lower = name.toLowerCase();
  if (lower in FORMAT_COLOR_NAMES)
    return FORMAT_COLOR_NAMES[lower as keyof typeof FORMAT_COLOR_NAMES];
  const indexed = /^color\s*(\d+)$/.exec(lower);
  if (!indexed) return undefined;
  return LEGACY_PALETTE[Number(indexed[1]) - 1];
}
