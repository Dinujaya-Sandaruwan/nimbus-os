import type { Sheet } from '../model/sheet';
import type { Workbook } from '../model/workbook';

import type { PackageReader, PackageWriter, Rel } from './package';
import type { Markup } from './xml';

/**
 * How features add their own parts to Excel files, without editing the
 * reader and writer in features/xlsx.
 *
 * The core reads and writes what every workbook has: sheets, cells,
 * formulas, styles, sizes, merges, views, names. Everything else a
 * worksheet or workbook can hold (conditional formats, data validation,
 * hyperlinks, autofilters, print setup, comments, tables, drawings,
 * sparklines) belongs to a feature, which describes its share of the file
 * as an `XlsxExtension` and hands it to `readXlsx`/`writeXlsx` (app/
 * composes them, since features can't import each other):
 *
 * ```ts
 * export const hyperlinksXlsx: XlsxExtension = {
 *   name: 'hyperlinks',
 *   worksheet: {
 *     hyperlinks: {
 *       read: ([element], ctx) => { ...ctx.rels.get(relAttr(link))... ctx.sheet... },
 *       write: (ctx) => el('hyperlinks', {}, ...links.map((link) =>
 *         el('hyperlink', { ref, 'r:id': ctx.addRel(REL_HYPERLINK, link.url, true) }))),
 *     },
 *   },
 * };
 * ```
 *
 * - `worksheet` and `workbook` hooks are keyed by the child element they
 *   own, by local name. `read` gets every such element of the part, in file
 *   order; `write` returns the markup for them (one element or several, as
 *   `conditionalFormatting` repeats), or nothing to leave them out. The
 *   writer places each in the order the schema demands (CT_Worksheet,
 *   CT_Workbook below), so hooks needn't care where they land. The core's
 *   own elements can't be claimed, and two extensions can't claim one.
 * - `worksheetExt` hooks own one `<ext uri="...">` of the worksheet's
 *   `extLst` (Excel 2010's conditional formats, sparklines), by uri; `write`
 *   returns the whole `<ext>`, namespace declarations included.
 * - Parts of their own (a drawing, the comments, a table) are added from a
 *   hook through the context: `ctx.pkg.addPart(...)` and `ctx.addRel(...)`
 *   for the `r:id` that points at it; on reading, `ctx.rels` and
 *   `ctx.pkg.xml(...)` lead to them.
 * - `readPackage`/`writePackage` run once per file, after the core has read
 *   every sheet and before the package is zipped, for parts no element
 *   points at (pivot caches, custom XML).
 * - Differential formats (`dxfs` in styles.xml), which conditional formats
 *   and tables refer to by index: read them from `ctx.dxfs`, add them with
 *   `ctx.addDxf(markup)`.
 *
 * Read hooks run once every sheet is read (cells, names and all), sheets
 * first, then the workbook, then `readPackage`; a hook only hears of
 * elements a file has, and should tolerate whatever they hold. Write hooks
 * run as each part is written; the core writes default `pageMargins`,
 * which a hook writing its own replaces.
 *
 * Where a feature keeps what it reads is its own business: usually a field
 * of the Sheet or Workbook in shared/model, added with the feature.
 */
export interface XlsxExtension {
  /** For error messages. */
  name: string;
  worksheet?: Partial<
    Record<WorksheetHookElement, ElementHook<SheetReadContext, SheetWriteContext>>
  >;
  workbook?: Partial<
    Record<WorkbookHookElement, ElementHook<WorkbookReadContext, WorkbookWriteContext>>
  >;
  worksheetExt?: Record<string, ElementHook<SheetReadContext, SheetWriteContext>>;
  readPackage?: (ctx: WorkbookReadContext) => void;
  writePackage?: (ctx: WorkbookWriteContext) => void;
}

export interface ElementHook<Read, Write> {
  read?: (elements: Element[], ctx: Read) => void;
  write?: (ctx: Write) => Markup;
}

export interface WorkbookReadContext {
  workbook: Workbook;
  pkg: PackageReader;
  /** The path of the workbook part, as `xl/workbook.xml`. */
  path: string;
  rels: Map<string, Rel>;
  /** styles.xml's differential formats, by index. */
  dxfs: Element[];
  /** The format code a `numFmtId` stands for: styles.xml's own, or a built-in one. */
  numFmtCode?: (id: number) => string | undefined;
  /** The sheet id each `localSheetId` (a position among the workbook's sheets) means. */
  sheetAt: (index: number) => Sheet | undefined;
}

/** For worksheet hooks, `path` and `rels` are the worksheet part's. */
export interface SheetReadContext extends WorkbookReadContext {
  sheet: Sheet;
}

export interface WorkbookWriteContext {
  workbook: Workbook;
  pkg: PackageWriter;
  /** `xl/workbook.xml`. */
  path: string;
  /** Adds a differential format (a `<dxf>`'s markup) to styles.xml and returns its index. */
  addDxf: (markup: string) => number;
  /** The `cellXfs` index a model style id is written as. */
  xfOf: (styleId: number | undefined) => number;
  /** The `numFmtId` a number format code is written as, adding it to styles.xml when custom. */
  numFmtId?: (code: string) => number;
  /** A relationship from the workbook part. */
  addRel: (type: string, target: string, external?: boolean) => string;
}

/** For worksheet hooks, `path` is the worksheet part's, as `xl/worksheets/sheet1.xml`. */
export interface SheetWriteContext extends WorkbookWriteContext {
  sheet: Sheet;
  /** The sheet's position, which `localSheetId` refers to. */
  index: number;
  /** A relationship from this sheet's part, as `r:id` attributes need. */
  addRel: (type: string, target: string, external?: boolean) => string;
}

/** CT_Worksheet's children, in the order the schema requires them. */
export const WORKSHEET_ORDER = [
  'sheetPr',
  'dimension',
  'sheetViews',
  'sheetFormatPr',
  'cols',
  'sheetData',
  'sheetCalcPr',
  'sheetProtection',
  'protectedRanges',
  'scenarios',
  'autoFilter',
  'sortState',
  'dataConsolidate',
  'customSheetViews',
  'mergeCells',
  'phoneticPr',
  'conditionalFormatting',
  'dataValidations',
  'hyperlinks',
  'printOptions',
  'pageMargins',
  'pageSetup',
  'headerFooter',
  'rowBreaks',
  'colBreaks',
  'customProperties',
  'cellWatches',
  'ignoredErrors',
  'smartTags',
  'drawing',
  'legacyDrawing',
  'legacyDrawingHF',
  'drawingHF',
  'picture',
  'oleObjects',
  'controls',
  'webPublishItems',
  'tableParts',
  'extLst',
] as const;

export type WorksheetElement = (typeof WORKSHEET_ORDER)[number];

/** The worksheet elements the core reads and writes itself. */
export const CORE_WORKSHEET_ELEMENTS = [
  'sheetPr',
  'dimension',
  'sheetViews',
  'sheetFormatPr',
  'cols',
  'sheetData',
  'mergeCells',
  'extLst',
] as const;

export type WorksheetHookElement = Exclude<
  WorksheetElement,
  (typeof CORE_WORKSHEET_ELEMENTS)[number]
>;

/** CT_Workbook's children, in the order the schema requires them. */
export const WORKBOOK_ORDER = [
  'fileVersion',
  'fileSharing',
  'workbookPr',
  'workbookProtection',
  'bookViews',
  'sheets',
  'functionGroups',
  'externalReferences',
  'definedNames',
  'calcPr',
  'oleSize',
  'customWorkbookViews',
  'pivotCaches',
  'smartTagPr',
  'smartTagTypes',
  'webPublishing',
  'fileRecoveryPr',
  'webPublishObjects',
  'extLst',
] as const;

export type WorkbookElement = (typeof WORKBOOK_ORDER)[number];

export const CORE_WORKBOOK_ELEMENTS = [
  'fileVersion',
  'workbookPr',
  'bookViews',
  'sheets',
  'definedNames',
  'calcPr',
  'extLst',
] as const;

export type WorkbookHookElement = Exclude<WorkbookElement, (typeof CORE_WORKBOOK_ELEMENTS)[number]>;

/**
 * Throws when extensions claim the same element or extLst entry, or one
 * the core writes itself; otherwise the files they'd write could be
 * invalid.
 */
export function checkExtensions(extensions: readonly XlsxExtension[]): void {
  const owners = new Map<string, string>();
  const claim = (key: string, core: readonly string[], element: string, name: string) => {
    if (core.includes(element))
      throw new Error(`Extension ${name} can't own <${element}>: Sheets writes it itself`);
    const owner = owners.get(key);
    if (owner) throw new Error(`Extensions ${owner} and ${name} both own ${key}`);
    owners.set(key, name);
  };
  for (const ext of extensions) {
    for (const element of Object.keys(ext.worksheet ?? {}))
      claim(`worksheet ${element}`, CORE_WORKSHEET_ELEMENTS, element, ext.name);
    for (const element of Object.keys(ext.workbook ?? {}))
      claim(`workbook ${element}`, CORE_WORKBOOK_ELEMENTS, element, ext.name);
    for (const uri of Object.keys(ext.worksheetExt ?? {}))
      claim(`worksheet ext ${uri.toLowerCase()}`, [], uri, ext.name);
  }
}

/**
 * Puts markup for a part's children in schema order: `parts` maps element
 * names to their markup, and names not in `order` throw, since writing
 * them anywhere would make the file invalid.
 */
export function inSchemaOrder(
  order: readonly string[],
  parts: ReadonlyMap<string, Markup>,
): Markup[] {
  for (const name of parts.keys())
    if (!order.includes(name)) throw new Error(`<${name}> has no place in this part`);
  return order.map((name) => parts.get(name));
}
