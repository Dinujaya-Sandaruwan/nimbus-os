import type { PivotStyleInfo } from '../../shared/model/pivot';
import type { BorderEdge, CellStyle, Color } from '../../shared/model/styles';
import type { PivotRender } from './render';

/**
 * PivotTable styles as overlays on the cells' own formats. Excel's 84 built-in
 * styles follow a pattern: Light, Medium and Dark each come in four
 * variants of seven colours (Text 1, then Accent 1 to 6), so the look is
 * worked out from the style's number rather than listed one by one.
 */

export type PivotStyleGroup = 'Light' | 'Medium' | 'Dark';

/** Every built-in PivotTable style, in the Design tab's gallery order. */
export const PIVOT_STYLE_NAMES: readonly string[] = (['Light', 'Medium', 'Dark'] as const).flatMap(
  (group) => Array.from({ length: 28 }, (_, i) => `PivotStyle${group}${String(i + 1)}`),
);

/** Splits `PivotStyleMedium9` into its group and number, or undefined for None or a custom style. */
export function parseStyleName(name: string): { group: PivotStyleGroup; n: number } | undefined {
  const match = /^PivotStyle(Light|Medium|Dark)(\d+)$/.exec(name);
  if (!match) return undefined;
  const n = Number(match[2]);
  if (n < 1 || n > 28) return undefined;
  return { group: match[1] as PivotStyleGroup, n };
}

/** The style's colour: Text 1 for the first of every seven, then Accent 1 to 6. */
function styleColor(n: number, tint?: number): Color {
  const index = (n - 1) % 7;
  const theme = index === 0 ? 1 : 3 + index;
  return tint === undefined ? { theme } : { theme, tint };
}

const WHITE: Color = { theme: 0 };

function solid(color: Color): Partial<CellStyle> {
  return { fill: { pattern: 'solid', color } };
}

function edge(color: Color, style: BorderEdge['style'] = 'thin'): BorderEdge {
  return { style, color };
}

/** How one style draws each part of a table. */
interface StyleParts {
  header: Partial<CellStyle>;
  rowSubheading: Partial<CellStyle>;
  subtotal: Partial<CellStyle>;
  grand: Partial<CellStyle>;
  stripe: Partial<CellStyle>;
  body: Partial<CellStyle>;
  /** The Grand Total column, which the Last Column option turns on. */
  lastColumn: Partial<CellStyle>;
  page: Partial<CellStyle>;
}

function styleParts(group: PivotStyleGroup, n: number): StyleParts {
  const variant = Math.floor((n - 1) / 7);
  const main = styleColor(n);
  const light = styleColor(n, 0.7999816888943144);
  const lighter = styleColor(n, 0.5999938962981048);
  const dark = styleColor(n, -0.249977111117893);
  const bold = { bold: true };
  if (group === 'Light') {
    const header: Partial<CellStyle> =
      variant === 1
        ? { ...bold, ...solid(main), fontColor: WHITE }
        : variant === 2
          ? { ...bold, ...solid(light), borderBottom: edge(main) }
          : { ...bold, borderBottom: edge(main) };
    return {
      header,
      rowSubheading: variant === 3 ? { ...bold, ...solid(light) } : bold,
      subtotal: bold,
      grand: {
        ...bold,
        borderTop: edge(main, variant === 1 ? 'thin' : 'double'),
        ...(variant === 2 ? solid(light) : {}),
      },
      stripe: variant === 0 ? { borderTop: edge(light) } : solid(light),
      body: {},
      lastColumn: bold,
      page: variant === 1 ? { borderBottom: edge(main) } : {},
    };
  }
  if (group === 'Medium') {
    return {
      header: { ...bold, ...solid(variant >= 2 ? dark : main), fontColor: WHITE },
      rowSubheading: { ...bold, ...(variant % 2 ? solid(lighter) : {}) },
      subtotal: { ...bold, ...solid(light) },
      grand: { ...bold, ...solid(lighter), borderTop: edge(main, 'double') },
      stripe: solid(variant % 2 ? lighter : light),
      body: variant === 3 ? solid(light) : {},
      lastColumn: { ...bold, ...solid(light) },
      page: solid(light),
    };
  }
  return {
    header: { ...bold, ...solid(dark), fontColor: WHITE },
    rowSubheading: { ...bold, ...solid(main), fontColor: WHITE },
    subtotal: { ...bold, ...solid(lighter) },
    grand: { ...bold, ...solid(dark), fontColor: WHITE },
    stripe: solid(lighter),
    body: solid(light),
    lastColumn: { ...bold, ...solid(lighter) },
    page: { ...solid(dark), fontColor: WHITE },
  };
}

/**
 * The formats a PivotTable's style, number formats and compact indents put
 * on its cells, keyed `row,col`. The grid paints these over the cells' own
 * formats unless the user has formatted the cell.
 */
export function pivotStyleOverlay(
  render: PivotRender,
  style: PivotStyleInfo,
): Map<string, Partial<CellStyle>> {
  const out = new Map<string, Partial<CellStyle>>();
  const put = (row: number, col: number, patch: Partial<CellStyle>) => {
    const key = `${String(row)},${String(col)}`;
    out.set(key, { ...out.get(key), ...patch });
  };
  const parsed = parseStyleName(style.name);
  const { range, headerRows } = render;

  if (parsed && !render.empty) {
    const parts = styleParts(parsed.group, parsed.n);
    const lineAt = new Map(render.lines.map((line) => [line.row, line]));
    const columns = render.columns.filter((c) => c.col >= range.left && c.col <= range.right);
    const dataColumns = columns.filter((c) => c.kind !== 'label');
    let itemIndex = 0;
    for (let row = range.top; row <= range.bottom; row++) {
      const header = row < range.top + headerRows;
      const line = lineAt.get(row);
      if (line?.kind === 'item') itemIndex++;
      let rowPatch: Partial<CellStyle> = parts.body;
      if (header) rowPatch = style.colHeaders ? parts.header : { bold: true };
      else if (line?.kind === 'grand') rowPatch = parts.grand;
      else if (line?.kind === 'subtotal') rowPatch = parts.subtotal;
      else if (line?.kind === 'header') {
        rowPatch = style.rowHeaders ? parts.rowSubheading : {};
        if (line.level > 0) rowPatch = { ...rowPatch, fill: undefined };
      } else if (line?.kind === 'item' && style.rowStripes && itemIndex % 2 === 1)
        rowPatch = { ...parts.body, ...parts.stripe };
      for (let col = range.left; col <= range.right; col++) {
        let patch = rowPatch;
        const column = columns.find((c) => c.col === col);
        if (!header && line?.kind !== 'grand') {
          if (column?.kind === 'grand' && style.lastColumn)
            patch = { ...patch, ...parts.grand, ...parts.lastColumn, borderTop: undefined };
          else if (
            style.colStripes &&
            column?.kind === 'item' &&
            dataColumns.indexOf(column) % 2 === 0 &&
            line?.kind === 'item'
          )
            patch = { ...patch, ...parts.stripe };
          if (column?.kind === 'label' && style.rowHeaders && line?.kind !== 'item')
            patch = { ...patch, bold: true };
        }
        put(row, col, clean(patch));
      }
    }
    if (render.pageRange) {
      const page = render.pageRange;
      for (let row = page.top; row <= page.bottom; row++)
        for (let col = page.left; col <= page.right; col++)
          if (render.cells.some((c) => c.row === row && c.col === col)) put(row, col, parts.page);
    }
  }

  for (const cell of render.cells) {
    if (cell.numFmt) put(cell.row, cell.col, { numFmt: cell.numFmt });
    if (cell.indent) put(cell.row, cell.col, { indent: cell.indent, hAlign: 'left' });
    if (cell.kind === 'rowLabel' && cell.total === 'grand') put(cell.row, cell.col, { bold: true });
  }
  return out;
}

function clean(patch: Partial<CellStyle>): Partial<CellStyle> {
  const out: Partial<CellStyle> = {};
  for (const [key, value] of Object.entries(patch) as [keyof CellStyle, unknown][])
    if (value !== undefined) (out as Record<string, unknown>)[key] = value;
  return out;
}

/** The rows of a gallery thumbnail: a header, a group with two items, then the grand total. */
const THUMBNAIL_ROWS = ['header', 'group', 'item', 'item', 'grand'] as const;

/**
 * A style as the Design tab's gallery draws it: five rows of four cells
 * (labels, then three value columns) with the parts the style options
 * turn on, or plain cells for None.
 */
export function pivotStyleThumbnail(
  name: string,
  options: Omit<PivotStyleInfo, 'name'>,
): Partial<CellStyle>[][] {
  const parsed = parseStyleName(name);
  if (!parsed) return THUMBNAIL_ROWS.map(() => [{}, {}, {}, {}]);
  const parts = styleParts(parsed.group, parsed.n);
  let item = 0;
  return THUMBNAIL_ROWS.map((kind) => {
    if (kind === 'item') item++;
    const row =
      kind === 'header'
        ? options.colHeaders
          ? parts.header
          : { bold: true }
        : kind === 'grand'
          ? parts.grand
          : kind === 'group'
            ? options.rowHeaders
              ? parts.rowSubheading
              : {}
            : options.rowStripes && item % 2 === 0
              ? { ...parts.body, ...parts.stripe }
              : parts.body;
    return [0, 1, 2, 3].map((col) => {
      if (kind !== 'item' || col === 0 || !options.colStripes || col % 2 === 0) return clean(row);
      return clean({ ...row, ...parts.stripe });
    });
  });
}
