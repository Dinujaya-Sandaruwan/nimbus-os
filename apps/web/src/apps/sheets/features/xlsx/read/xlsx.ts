import { builtinFormatCode } from '../../../shared/format/catalog';
import { createSheet, type Sheet } from '../../../shared/model/sheet';
import { styleId } from '../../../shared/model/styles';
import { createWorkbook, type Workbook } from '../../../shared/model/workbook';
import {
  checkExtensions,
  type WorkbookReadContext,
  type XlsxExtension,
} from '../../../shared/ooxml/extension';
import { kid } from '../../../shared/ooxml/xml';
import { isRel, REL } from '../parts';

import { readSheetHooks, readWorkbookHooks } from './extensions';
import { readDefinedNames } from './names';
import { openPackage, relOfType, XlsxError } from './package';
import { readProperties } from './properties';
import { readSharedStrings } from './strings';
import { readStyles } from './styles';
import { readTheme } from './theme';
import { readWorkbookInfo, uniqueSheetNames } from './workbook';
import { readWorksheet, type WorksheetContext } from './worksheet';

/** A workbook read from a file, and whether it needs calculating before it's shown as current. */
export interface OpenedWorkbook {
  workbook: Workbook;
  /**
   * Some formulas came without saved values, or the file asks to be
   * recalculated when opened: call `engine.calculateFull()` once an Engine
   * has the workbook. Otherwise the saved values are shown as they are.
   */
  recalculate: boolean;
}

export interface ReadXlsxOptions {
  /** Features' shares of the file (see shared/ooxml/extension.ts). */
  extensions?: readonly XlsxExtension[];
}

/**
 * An Excel workbook (`.xlsx`, `.xlsm`, `.xltx`) as a Workbook: the package's
 * root relationships lead to workbook.xml, whose relationships lead to the
 * sheets, styles, shared strings and theme. Formulas keep the values saved
 * with them, so a file shows as Excel left it without calculating. Parts
 * Sheets doesn't know (charts, pivot tables, VBA) are skipped, and so are
 * chart sheets. Throws an `XlsxError`, saying why, when the file can't be
 * read at all.
 */
export async function readXlsx(
  bytes: Uint8Array,
  options: ReadXlsxOptions = {},
): Promise<OpenedWorkbook> {
  await Promise.resolve();
  const extensions = options.extensions ?? [];
  checkExtensions(extensions);
  const pkg = openPackage(bytes);
  const main = relOfType(pkg.rels(''), (type) => isRel(type, REL.officeDocument));
  const root = main ? pkg.xml(main.target)?.documentElement : undefined;
  if (!main || root?.localName !== 'workbook')
    throw new XlsxError('The file isn’t an Excel workbook, or it is damaged.');
  const rels = pkg.rels(main.target);
  const partOf = (type: string) => {
    const rel = relOfType(rels, (relType) => isRel(relType, type));
    return rel ? pkg.xml(rel.target) : null;
  };

  const info = readWorkbookInfo(root);
  const workbook = createWorkbook();
  workbook.sheets = [];
  workbook.date1904 = info.date1904;
  workbook.calc = info.calc;
  workbook.theme = readTheme(partOf(REL.theme));
  const styles = readStyles(partOf(REL.styles));
  // Model style ids by cellXfs index. A cell without `s` has xf 0, which
  // isn't always Calibri 11 (LibreOffice's is Arial 10), so it's looked up too.
  const styleIds = new Map<number, number>();
  const ctx: WorksheetContext = {
    strings: readSharedStrings(partOf(REL.sharedStrings)),
    readColor: styles.readColor,
    style: (xf = 0) => {
      let id = styleIds.get(xf);
      if (id === undefined) {
        const style = styles.xfs[xf] ?? styles.xfs[0];
        id = style ? styleId(workbook.styles, style) : 0;
        styleIds.set(xf, id);
      }
      return id;
    },
    dateSystem: info.date1904 ? 1904 : 1900,
    stale: false,
  };

  // Chart sheets and dialog sheets are left out; positions still count them.
  const worksheets: { at: number; target: string; sheet?: Sheet; root?: Element }[] = [];
  info.sheets.forEach((entry, at) => {
    const rel = entry.relId === null ? undefined : rels.get(entry.relId);
    if (rel && !rel.external && isRel(rel.type, REL.worksheet))
      worksheets.push({ at, target: rel.target });
  });
  if (!worksheets.length) throw new XlsxError('The workbook has no worksheets Sheets can show.');
  const names = uniqueSheetNames(worksheets.map(({ at }) => info.sheets[at]?.name ?? ''));
  worksheets.forEach((entry, index) => {
    const sheet = createSheet(index + 1, names[index] ?? `Sheet${String(index + 1)}`);
    sheet.visibility = info.sheets[entry.at]?.visibility ?? 'visible';
    entry.sheet = sheet;
    workbook.sheets.push(sheet);
    entry.root = pkg.xml(entry.target)?.documentElement;
    readWorksheet(entry.root, sheet, ctx);
  });
  workbook.nextSheetId = workbook.sheets.length + 1;
  const sheetAt = (at: number) => worksheets.find((entry) => entry.at === at)?.sheet;
  workbook.names = readDefinedNames(kid(root, 'definedNames'), (at) => sheetAt(at)?.id);
  const docProp = (type: string) => {
    const rel = relOfType(pkg.rels(''), (relType) => isRel(relType, type));
    return rel ? pkg.xml(rel.target) : null;
  };
  workbook.properties = readProperties(docProp(REL.core), docProp(REL.app));

  // Excel needs a visible sheet in front.
  if (!workbook.sheets.some((sheet) => sheet.visibility === 'visible') && workbook.sheets[0])
    workbook.sheets[0].visibility = 'visible';
  const active = worksheets.find(({ at }) => at === info.activeTab)?.sheet;
  workbook.activeSheet =
    active?.visibility === 'visible'
      ? active.id
      : (workbook.sheets.find((sheet) => sheet.visibility === 'visible')?.id ?? 1);

  if (extensions.length) {
    // Once every sheet is in, so hooks can refer to any of them.
    const base: WorkbookReadContext = {
      workbook,
      pkg,
      path: main.target,
      rels,
      dxfs: styles.dxfs,
      numFmtCode: (id) => styles.numFmts.get(id) ?? builtinFormatCode(id),
      sheetAt,
    };
    for (const { target, sheet, root: sheetRoot } of worksheets)
      if (sheet)
        readSheetHooks(sheetRoot, extensions, {
          ...base,
          sheet,
          path: target,
          rels: pkg.rels(target),
        });
    readWorkbookHooks(root, extensions, base);
  }

  return { workbook, recalculate: ctx.stale || info.fullCalcOnLoad };
}
