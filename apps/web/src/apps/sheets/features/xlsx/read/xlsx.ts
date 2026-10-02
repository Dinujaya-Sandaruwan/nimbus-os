import { createSheet, type Sheet } from '../../../shared/model/sheet';
import { createWorkbook, type Workbook } from '../../../shared/model/workbook';
import { kid } from '../../../shared/ooxml/xml';
import { isRel, REL } from '../parts';

import { readSheetData, type CellContext } from './cells';
import { openPackage, relOfType, XlsxError } from './package';
import { readSharedStrings } from './strings';
import { readWorkbookInfo, uniqueSheetNames } from './workbook';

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

/**
 * An Excel workbook (`.xlsx`, `.xlsm`, `.xltx`) as a Workbook: the package's
 * root relationships lead to workbook.xml, whose relationships lead to the
 * sheets, styles, shared strings and theme. Formulas keep the values saved
 * with them, so a file shows as Excel left it without calculating. Parts
 * Sheets doesn't know (charts, pivot tables, VBA) are skipped, and so are
 * chart sheets. Throws an `XlsxError`, saying why, when the file can't be
 * read at all.
 */
export async function readXlsx(bytes: Uint8Array): Promise<OpenedWorkbook> {
  await Promise.resolve();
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
  const ctx: CellContext = {
    strings: readSharedStrings(partOf(REL.sharedStrings)),
    style: () => 0,
    dateSystem: info.date1904 ? 1904 : 1900,
    stale: false,
  };

  // Chart sheets and dialog sheets are left out; positions still count them.
  const worksheets: { at: number; target: string; sheet?: Sheet }[] = [];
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
    const doc = pkg.xml(entry.target);
    readSheetData(kid(doc?.documentElement, 'sheetData'), sheet, ctx);
  });
  workbook.nextSheetId = workbook.sheets.length + 1;

  // Excel needs a visible sheet in front.
  if (!workbook.sheets.some((sheet) => sheet.visibility === 'visible') && workbook.sheets[0])
    workbook.sheets[0].visibility = 'visible';
  const active = worksheets.find(({ at }) => at === info.activeTab)?.sheet;
  workbook.activeSheet =
    active?.visibility === 'visible'
      ? active.id
      : (workbook.sheets.find((sheet) => sheet.visibility === 'visible')?.id ?? 1);

  return { workbook, recalculate: ctx.stale };
}
