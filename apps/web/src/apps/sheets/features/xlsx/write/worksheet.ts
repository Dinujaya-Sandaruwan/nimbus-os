import { cellName } from '../../../shared/model/address';
import { usedRange } from '../../../shared/model/cells';
import { outlineDepth } from '../../../shared/model/outline';
import {
  DEFAULT_COL_WIDTH,
  DEFAULT_ROW_HEIGHT,
  pxToPoints,
  type Sheet,
} from '../../../shared/model/sheet';
import { inSchemaOrder, WORKSHEET_ORDER } from '../../../shared/ooxml/extension';
import { el, NS, part, type Markup } from '../../../shared/ooxml/xml';

import { refOf, sheetDataXml, type CellWriteContext } from './cells';
import { colorAttrs } from './colors';

/** A width in pixels as `<col width>` and `defaultColWidth` store it: characters, padding included, to 1/256. */
export const pxToWidth = (px: number) => Math.trunc((px / 7) * 256) / 256;

export interface SheetWriteState extends CellWriteContext {
  /** The sheet in front, whose tab is selected. */
  active: boolean;
}

function sheetPr(sheet: Sheet): Markup {
  const outline = sheet.outline;
  const outlinePr =
    outline &&
    !(outline.summaryBelow && outline.summaryRight) &&
    el('outlinePr', {
      summaryBelow: outline.summaryBelow ? undefined : 0,
      summaryRight: outline.summaryRight ? undefined : 0,
    });
  const fit = sheet.pageSetup?.fitTo && el('pageSetUpPr', { fitToPage: 1 });
  if (!sheet.tabColor && !outlinePr && !fit) return null;
  return el(
    'sheetPr',
    {},
    sheet.tabColor && el('tabColor', colorAttrs(sheet.tabColor)),
    outlinePr,
    fit,
  );
}

function sheetViews(sheet: Sheet, active: boolean): Markup {
  const { freeze, selection } = sheet;
  const rows = freeze?.rows ?? 0;
  const cols = freeze?.cols ?? 0;
  const pane = rows && cols ? 'bottomRight' : rows ? 'bottomLeft' : cols ? 'topRight' : undefined;
  return el(
    'sheetViews',
    {},
    el(
      'sheetView',
      {
        tabSelected: active ? 1 : undefined,
        topLeftCell:
          freeze?.top || freeze?.left ? cellName(freeze.top ?? 0, freeze.left ?? 0) : undefined,
        showGridLines: sheet.showGridlines ? undefined : 0,
        showFormulas: sheet.showFormulas ? 1 : undefined,
        zoomScale: sheet.zoom === 100 ? undefined : sheet.zoom,
        zoomScaleNormal: sheet.zoom === 100 ? undefined : sheet.zoom,
        workbookViewId: 0,
      },
      pane &&
        el('pane', {
          xSplit: cols || undefined,
          ySplit: rows || undefined,
          topLeftCell: cellName(rows, cols),
          activePane: pane,
          state: 'frozen',
        }),
      el('selection', {
        pane,
        activeCell: cellName(selection.active.row, selection.active.col),
        sqref:
          selection.ranges.map(refOf).join(' ') ||
          cellName(selection.active.row, selection.active.col),
      }),
    ),
  );
}

function sheetFormatPr(sheet: Sheet): Markup {
  return el('sheetFormatPr', {
    defaultColWidth:
      sheet.defaultColWidth === DEFAULT_COL_WIDTH ? undefined : pxToWidth(sheet.defaultColWidth),
    defaultRowHeight: pxToPoints(sheet.defaultRowHeight),
    customHeight: sheet.defaultRowHeight === DEFAULT_ROW_HEIGHT ? undefined : 1,
    outlineLevelRow: outlineDepth(sheet.outline, 'rows') || undefined,
    outlineLevelCol: outlineDepth(sheet.outline, 'cols') || undefined,
  });
}

/** `<cols>`: runs of adjacent columns with the same width, hidden state and style, as one `<col>` each. */
function cols(sheet: Sheet, xfOf: (styleId: number | undefined) => number): Markup {
  const indexes = new Set<number>([
    ...sheet.colWidths.keys(),
    ...sheet.hiddenCols,
    ...sheet.colStyles.keys(),
    ...(sheet.outline?.cols.keys() ?? []),
    ...(sheet.outline?.collapsedCols ?? []),
  ]);
  const runs: {
    min: number;
    max: number;
    key: string;
    attrs: Record<string, number | undefined>;
  }[] = [];
  for (const col of [...indexes].sort((a, b) => a - b)) {
    const width = sheet.colWidths.get(col);
    const style = xfOf(sheet.colStyles.get(col));
    const attrs = {
      width: pxToWidth(width ?? sheet.defaultColWidth),
      style: style || undefined,
      hidden: sheet.hiddenCols.has(col) ? 1 : undefined,
      customWidth: width === undefined ? undefined : 1,
      outlineLevel: sheet.outline?.cols.get(col),
      collapsed: sheet.outline?.collapsedCols.has(col) ? 1 : undefined,
    };
    const key = JSON.stringify(attrs);
    const last = runs.at(-1);
    if (last?.max === col - 1 && last.key === key) last.max = col;
    else runs.push({ min: col, max: col, key, attrs });
  }
  return (
    runs.length > 0 &&
    el(
      'cols',
      {},
      runs.map(({ min, max, attrs }) => el('col', { min: min + 1, max: max + 1, ...attrs })),
    )
  );
}

function mergeCells(sheet: Sheet): Markup {
  return (
    sheet.merges.length > 0 &&
    el(
      'mergeCells',
      { count: sheet.merges.length },
      sheet.merges.map((merge) => el('mergeCell', { ref: refOf(merge) })),
    )
  );
}

/**
 * A worksheet's own elements by name, which the part is assembled from in
 * the schema's order.
 */
export function worksheetElements(sheet: Sheet, state: SheetWriteState): Map<string, Markup> {
  const used = usedRange(sheet);
  return new Map<string, Markup>([
    ['sheetPr', sheetPr(sheet)],
    ['dimension', el('dimension', { ref: used ? refOf(used) : 'A1' })],
    ['sheetViews', sheetViews(sheet, state.active)],
    ['sheetFormatPr', sheetFormatPr(sheet)],
    ['cols', cols(sheet, state.xfOf)],
    ['sheetData', sheetDataXml(sheet, state)],
    ['mergeCells', mergeCells(sheet)],
    [
      'pageMargins',
      el('pageMargins', {
        left: 0.7,
        right: 0.7,
        top: 0.75,
        bottom: 0.75,
        header: 0.3,
        footer: 0.3,
      }),
    ],
  ]);
}

/** The worksheet part, its children in `order`. */
export function worksheetPart(elements: ReadonlyMap<string, Markup>): string {
  return part(
    el('worksheet', { xmlns: NS.main, 'xmlns:r': NS.r }, inSchemaOrder(WORKSHEET_ORDER, elements)),
  );
}
