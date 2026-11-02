import type { Command } from 'prosemirror-state';

import { docAttrs } from '../../shared/model/document';
import type { Border, StyleDef, TableBorders, TableRegionProps } from '../../shared/model/types';

import { setTableAttrs } from './tableCommands';

/**
 * Word's table styles under their own names and ids, so a document saved
 * here opens in Word showing the style it knows. Only those a document uses
 * are written to it: a style joins the document when it is first picked.
 */

const line = (color: string, width = 0.5, style: Border['style'] = 'single'): Border => ({
  style,
  width,
  color,
  space: 0,
});

/** The same line round the outside of the table and between its cells. */
const grid = (border: Border): TableBorders => ({
  top: border,
  bottom: border,
  left: border,
  right: border,
  insideH: border,
  insideV: border,
});

const WHITE = 'background1';
const GREY = '#BFBFBF';
const BAND = '#F2F2F2';

const bold = { run: { bold: true } };
const onColor = (color: string): TableRegionProps => ({
  shading: color,
  run: { bold: true, color: WHITE },
});

const style = (
  id: string,
  name: string,
  table: NonNullable<StyleDef['table']>,
  extra: Partial<StyleDef> = {},
): StyleDef => ({
  id,
  name,
  type: 'table',
  basedOn: 'TableNormal',
  para: { spaceAfter: 0, line: 1, lineRule: 'auto' },
  table,
  ...extra,
});

/** The six accents, and plain black as Word's unsuffixed styles have it. */
const COLORS = ['text1', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'] as const;

function suffix(color: (typeof COLORS)[number]): { id: string; name: string } {
  if (color === 'text1') return { id: '', name: '' };
  const n = color.slice(-1);
  return { id: `-Accent${n}`, name: ` - Accent ${n}` };
}

const family = (make: (color: string, id: string, name: string) => StyleDef): StyleDef[] =>
  COLORS.map((color) => {
    const { id, name } = suffix(color);
    return make(color, id, name);
  });

const PLAIN: StyleDef[] = [
  style('TableGrid', 'Table Grid', { wholeTable: { borders: grid(line('auto')) } }),
  style('TableGridLight', 'Grid Table Light', { wholeTable: { borders: grid(line(GREY)) } }),
  style('PlainTable1', 'Plain Table 1', {
    wholeTable: { borders: grid(line(GREY)) },
    firstRow: bold,
    lastRow: { ...bold, borders: { top: line(GREY, 1.5, 'double') } },
    firstCol: bold,
    lastCol: bold,
    band1Horz: { shading: BAND },
    band1Vert: { shading: BAND },
  }),
  style('PlainTable2', 'Plain Table 2', {
    wholeTable: {
      borders: { top: line('#7F7F7F'), bottom: line('#7F7F7F') },
    },
    firstRow: { ...bold, borders: { bottom: line('#7F7F7F') } },
    lastRow: { ...bold, borders: { top: line('#7F7F7F') } },
    firstCol: bold,
    lastCol: bold,
    band1Horz: { borders: { top: line('#7F7F7F'), bottom: line('#7F7F7F') } },
    band1Vert: { borders: { left: line('#7F7F7F'), right: line('#7F7F7F') } },
  }),
  style('PlainTable3', 'Plain Table 3', {
    firstRow: { run: { bold: true, caps: true }, borders: { bottom: line('#7F7F7F') } },
    lastRow: { ...bold, borders: { top: line('#7F7F7F') } },
    firstCol: { run: { bold: true, caps: true } },
    lastCol: { run: { bold: true, caps: true } },
    band1Horz: { shading: BAND },
    band1Vert: { shading: BAND },
  }),
  style('PlainTable4', 'Plain Table 4', {
    firstRow: bold,
    lastRow: bold,
    firstCol: bold,
    lastCol: bold,
    band1Horz: { shading: BAND },
    band1Vert: { shading: BAND },
  }),
];

const GRID: StyleDef[] = [
  ...family((color, id, name) =>
    style(`GridTable1Light${id}`, `Grid Table 1 Light${name}`, {
      wholeTable: { borders: grid(line(`${color}+60`)) },
      firstRow: { ...bold, borders: { bottom: line(`${color}+40`, 1.5) } },
      lastRow: { ...bold, borders: { top: line(`${color}+40`, 1.5, 'double') } },
      firstCol: bold,
      lastCol: bold,
    }),
  ),
  ...family((color, id, name) =>
    style(`GridTable4${id}`, `Grid Table 4${name}`, {
      wholeTable: { borders: grid(line(`${color}+40`)) },
      firstRow: {
        ...onColor(color),
        borders: { top: line(color), bottom: line(color), left: line(color), right: line(color) },
      },
      lastRow: { ...bold, borders: { top: line(color, 1.5, 'double') } },
      firstCol: bold,
      lastCol: bold,
      band1Horz: { shading: `${color}+80` },
      band1Vert: { shading: `${color}+80` },
    }),
  ),
  ...family((color, id, name) =>
    style(`GridTable5Dark${id}`, `Grid Table 5 Dark${name}`, {
      wholeTable: { borders: grid(line(WHITE)), shading: `${color}+80` },
      firstRow: onColor(color),
      lastRow: { ...onColor(color), borders: { top: line(WHITE, 1.5) } },
      firstCol: onColor(color),
      lastCol: onColor(color),
      band1Horz: { shading: `${color}+60` },
      band1Vert: { shading: `${color}+60` },
    }),
  ),
];

const LIST: StyleDef[] = [
  ...family((color, id, name) =>
    style(`ListTable3${id}`, `List Table 3${name}`, {
      wholeTable: {
        borders: { top: line(color), bottom: line(color), left: line(color), right: line(color) },
      },
      firstRow: onColor(color),
      lastRow: { ...bold, borders: { top: line(color, 1.5, 'double') } },
      firstCol: bold,
      lastCol: bold,
      band1Horz: { borders: { top: line(color), bottom: line(color) } },
      band1Vert: { borders: { left: line(color), right: line(color) } },
    }),
  ),
  ...family((color, id, name) =>
    style(`ListTable4${id}`, `List Table 4${name}`, {
      wholeTable: {
        borders: {
          top: line(`${color}+40`),
          bottom: line(`${color}+40`),
          left: line(`${color}+40`),
          right: line(`${color}+40`),
          insideH: line(`${color}+40`),
        },
      },
      firstRow: onColor(color),
      lastRow: { ...bold, borders: { top: line(color, 1.5, 'double') } },
      firstCol: bold,
      lastCol: bold,
      band1Horz: { shading: `${color}+80` },
      band1Vert: { shading: `${color}+80` },
    }),
  ),
];

export const TABLE_STYLE_GROUPS: readonly { label: string; styles: StyleDef[] }[] = [
  { label: 'Plain Tables', styles: PLAIN },
  { label: 'Grid Tables', styles: GRID },
  { label: 'List Tables', styles: LIST },
];

/** The ones the ribbon shows without opening the gallery. */
export const QUICK_TABLE_STYLES = [
  'TableGrid',
  'PlainTable1',
  'GridTable1Light',
  'GridTable4-Accent1',
  'GridTable5Dark-Accent1',
  'ListTable3-Accent1',
  'ListTable4-Accent1',
];

export function tableStyleById(id: string): StyleDef | undefined {
  for (const group of TABLE_STYLE_GROUPS) {
    const found = group.styles.find((candidate) => candidate.id === id);
    if (found) return found;
  }
  return undefined;
}

/** Gives the table a style, adding it to the document's styles if it's new there. */
export function applyTableStyle(def: StyleDef): Command {
  return (state, dispatch) => {
    const applied = setTableAttrs({ style: def.id });
    if (!applied(state)) return false;
    if (dispatch) {
      const { styles } = docAttrs(state.doc);
      applied(state, (tr) => {
        if (!styles.byId[def.id]) {
          tr.setDocAttribute('styles', {
            ...styles,
            byId: { ...styles.byId, [def.id]: def },
          });
        }
        dispatch(tr);
      });
    }
    return true;
  };
}
