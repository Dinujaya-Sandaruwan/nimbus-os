import type { Workbook } from '../../../shared/model/workbook';
import {
  checkExtensions,
  type WorkbookWriteContext,
  type XlsxExtension,
} from '../../../shared/ooxml/extension';
import { CONTENT_TYPES, REL } from '../parts';

import { XlsxPackage } from './package';
import { formulaToFile, metadataPart } from './formulas';
import { writeSheetHooks, writeWorkbookHooks } from './extensions';
import { appPart, corePart } from './properties';
import { SharedStrings } from './strings';
import { StylesWriter } from './styles';
import { themePart } from './theme';
import { workbookElements, workbookPart } from './workbook';
import { worksheetElements, worksheetPart } from './worksheet';

export interface WriteXlsxOptions {
  /** The time saved as the file's modified (and, for a new workbook, created) date. */
  now?: Date;
  /** Features' shares of the file (see shared/ooxml/extension.ts). */
  extensions?: readonly XlsxExtension[];
}

const WORKBOOK = 'xl/workbook.xml';

/**
 * A workbook as an Excel file (`.xlsx`): the workbook part and a worksheet
 * part per sheet, with the shared strings, styles and theme they use, and
 * the document properties. Formulas are saved with their calculated
 * values, so Excel shows them without calculating; one without a value
 * makes Excel calculate the workbook when it opens it.
 */
export function writeXlsx(workbook: Workbook, options: WriteXlsxOptions = {}): Uint8Array {
  const extensions = options.extensions ?? [];
  checkExtensions(extensions);
  const pkg = new XlsxPackage();
  const strings = new SharedStrings();
  const styles = new StylesWriter(workbook.styles, workbook.theme.fonts.minor);
  // What writing the sheets found that the workbook part must say.
  const found = { stale: false, dynamicArrays: false };

  const base: WorkbookWriteContext = {
    workbook,
    pkg,
    path: WORKBOOK,
    addDxf: styles.addDxf,
    xfOf: styles.xfOf,
    numFmtId: styles.numFmtId,
    addRel: (type, target, external) => pkg.addRel(WORKBOOK, type, target, external),
  };

  pkg.addRel('', REL.officeDocument, WORKBOOK);
  pkg.addRel('', REL.core, 'docProps/core.xml');
  pkg.addRel('', REL.app, 'docProps/app.xml');

  const sheetRels = workbook.sheets.map((sheet, index) => {
    const path = `xl/worksheets/sheet${String(index + 1)}.xml`;
    const state = {
      strings,
      xfOf: styles.xfOf,
      stale: false,
      formula: formulaToFile,
      dynamicArrays: false,
      active: sheet.id === workbook.activeSheet,
    };
    const elements = worksheetElements(sheet, state);
    writeSheetHooks(elements, extensions, {
      ...base,
      sheet,
      index,
      path,
      addRel: (type, target, external) => pkg.addRel(path, type, target, external),
    });
    found.stale ||= state.stale;
    found.dynamicArrays ||= state.dynamicArrays;
    pkg.addPart(path, CONTENT_TYPES.worksheet, worksheetPart(elements));
    return pkg.addRel(WORKBOOK, REL.worksheet, path);
  });

  const elements = workbookElements(workbook, {
    sheetRels,
    formula: (text) => formulaToFile(text).text,
    fullCalcOnLoad: found.stale,
  });
  writeWorkbookHooks(elements, extensions, base);
  pkg.addPart(WORKBOOK, CONTENT_TYPES.workbook, workbookPart(elements));
  pkg.addRel(WORKBOOK, REL.theme, 'xl/theme/theme1.xml');
  pkg.addPart('xl/theme/theme1.xml', CONTENT_TYPES.theme, themePart(workbook.theme));
  if (found.dynamicArrays) {
    pkg.addRel(WORKBOOK, REL.sheetMetadata, 'xl/metadata.xml');
    pkg.addPart('xl/metadata.xml', CONTENT_TYPES.sheetMetadata, metadataPart());
  }
  if (strings.size) {
    pkg.addRel(WORKBOOK, REL.sharedStrings, 'xl/sharedStrings.xml');
    pkg.addPart('xl/sharedStrings.xml', CONTENT_TYPES.sharedStrings, strings.part());
  }
  for (const extension of extensions) extension.writePackage?.(base);
  // Last, as hooks add the differential formats it holds.
  pkg.addRel(WORKBOOK, REL.styles, 'xl/styles.xml');
  pkg.addPart('xl/styles.xml', CONTENT_TYPES.styles, styles.part());
  const now = options.now ?? new Date();
  pkg.addPart('docProps/core.xml', CONTENT_TYPES.core, corePart(workbook.properties, now));
  pkg.addPart('docProps/app.xml', CONTENT_TYPES.app, appPart(workbook.properties));
  return pkg.zip();
}
