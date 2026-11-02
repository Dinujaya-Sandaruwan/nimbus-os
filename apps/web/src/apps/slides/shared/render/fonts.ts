/**
 * Fonts. Decks name Office's fonts; here each draws in the metric-compatible
 * face Nimbus bundles when the machine doesn't have the real one, so lines
 * break where PowerPoint breaks them.
 */
import '@fontsource/carlito/400.css';
import '@fontsource/carlito/400-italic.css';
import '@fontsource/carlito/700.css';
import '@fontsource/carlito/700-italic.css';
import '@fontsource/caladea/400.css';
import '@fontsource/caladea/400-italic.css';
import '@fontsource/caladea/700.css';
import '@fontsource/caladea/700-italic.css';
import '@fontsource/tinos/400.css';
import '@fontsource/tinos/400-italic.css';
import '@fontsource/tinos/700.css';
import '@fontsource/tinos/700-italic.css';
import '@fontsource/arimo/400.css';
import '@fontsource/arimo/400-italic.css';
import '@fontsource/arimo/700.css';
import '@fontsource/arimo/700-italic.css';
import '@fontsource/cousine/400.css';
import '@fontsource/cousine/400-italic.css';
import '@fontsource/cousine/700.css';
import '@fontsource/cousine/700-italic.css';

const STACKS: Record<string, string> = {
  calibri: 'Calibri, Carlito, sans-serif',
  'calibri light': '"Calibri Light", Carlito, sans-serif',
  aptos: 'Aptos, Carlito, sans-serif',
  'aptos display': '"Aptos Display", Carlito, sans-serif',
  carlito: 'Carlito, Calibri, sans-serif',
  cambria: 'Cambria, Caladea, serif',
  caladea: 'Caladea, Cambria, serif',
  arial: 'Arial, Arimo, Helvetica, sans-serif',
  arimo: 'Arimo, Arial, sans-serif',
  helvetica: 'Helvetica, Arimo, Arial, sans-serif',
  'segoe ui': '"Segoe UI", Carlito, sans-serif',
  verdana: 'Verdana, Arimo, sans-serif',
  tahoma: 'Tahoma, Arimo, sans-serif',
  'times new roman': '"Times New Roman", Tinos, Times, serif',
  times: 'Times, Tinos, serif',
  georgia: 'Georgia, Tinos, serif',
  garamond: 'Garamond, Tinos, serif',
  'courier new': '"Courier New", Cousine, Courier, monospace',
  consolas: 'Consolas, Cousine, monospace',
};

export function fontStack(font: string): string {
  return STACKS[font.toLowerCase()] ?? `"${font.replace(/"/g, '')}", Carlito, sans-serif`;
}

/** The fonts offered in the font box, every one of which draws here. */
export const FONT_LIST = [
  'Arial',
  'Calibri',
  'Calibri Light',
  'Cambria',
  'Courier New',
  'Georgia',
  'Helvetica',
  'Segoe UI',
  'Tahoma',
  'Times New Roman',
  'Verdana',
];
