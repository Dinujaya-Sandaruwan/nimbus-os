/**
 * The metric-compatible faces Sheets draws Excel's usual fonts with when
 * the host lacks them, so text overflows and AutoFit lands where Excel's
 * does. Each covers several scripts; the browser downloads only the ranges
 * a workbook uses.
 */
import '@fontsource/carlito/400.css';
import '@fontsource/carlito/400-italic.css';
import '@fontsource/carlito/700.css';
import '@fontsource/carlito/700-italic.css';
import '@fontsource/caladea/400.css';
import '@fontsource/caladea/700.css';
import '@fontsource/tinos/400.css';
import '@fontsource/tinos/700.css';
import '@fontsource/arimo/400.css';
import '@fontsource/arimo/700.css';
import '@fontsource/cousine/400.css';

/** The bundled stand-in for each Microsoft font, by lower-cased name. */
const STAND_INS: Readonly<Record<string, string>> = {
  calibri: 'Carlito',
  'calibri light': 'Carlito',
  aptos: 'Carlito',
  'aptos narrow': 'Carlito',
  candara: 'Carlito',
  corbel: 'Carlito',
  cambria: 'Caladea',
  'times new roman': 'Tinos',
  georgia: 'Tinos',
  arial: 'Arimo',
  helvetica: 'Arimo',
  verdana: 'Arimo',
  tahoma: 'Arimo',
  'segoe ui': 'Arimo',
  'courier new': 'Cousine',
  consolas: 'Cousine',
};

const quote = (name: string) => `"${name.replace(/["\\]/g, '')}"`;

/** A CSS font-family list for a font name, with its bundled stand-in. */
export function fontFamily(name: string): string {
  const lower = name.toLowerCase();
  const standIn = STAND_INS[lower] ?? (/mono|courier|consol/.test(lower) ? 'Cousine' : 'Carlito');
  const generic =
    standIn === 'Cousine'
      ? 'monospace'
      : standIn === 'Carlito' || standIn === 'Arimo'
        ? 'sans-serif'
        : 'serif';
  return standIn.toLowerCase() === lower
    ? `${quote(name)}, ${generic}`
    : `${quote(name)}, ${quote(standIn)}, ${generic}`;
}
