import { isValidSheetName } from '../../../shared/model/sheet';
import { DEFAULT_CALC, type CalcSettings } from '../../../shared/model/workbook';
import { attr, boolAttr, kid, kidAt, kids, numAttr, relAttr } from '../../../shared/ooxml/xml';

/** A `<sheet>` of workbook.xml: what the tab is called and where its part is. */
export interface SheetEntry {
  name: string;
  relId: string | null;
  visibility: 'visible' | 'hidden' | 'veryHidden';
}

export interface WorkbookInfo {
  sheets: SheetEntry[];
  date1904: boolean;
  /** The position of the tab that was in front. */
  activeTab: number;
  calc: CalcSettings;
  /** The file asks to be calculated in full when opened. */
  fullCalcOnLoad: boolean;
}

/** workbook.xml's list of sheets and its settings. */
export function readWorkbookInfo(root: Element | undefined): WorkbookInfo {
  const calcPr = kid(root, 'calcPr');
  const sheets = kids(kid(root, 'sheets'), 'sheet').map((node): SheetEntry => {
    const state = attr(node, 'state');
    return {
      name: attr(node, 'name') ?? '',
      relId: relAttr(node),
      visibility: state === 'hidden' || state === 'veryHidden' ? state : 'visible',
    };
  });
  return {
    sheets,
    date1904: boolAttr(kid(root, 'workbookPr'), 'date1904', false),
    activeTab: numAttr(kidAt(root, 'bookViews', 'workbookView'), 'activeTab') ?? 0,
    calc: readCalc(calcPr),
    fullCalcOnLoad: boolAttr(calcPr, 'fullCalcOnLoad', false),
  };
}

/** `<calcPr>`: Automatic or Manual, and iterative calculation. */
function readCalc(calcPr: Element | undefined): CalcSettings {
  const count = numAttr(calcPr, 'iterateCount');
  const delta = numAttr(calcPr, 'iterateDelta');
  return {
    mode: attr(calcPr, 'calcMode') === 'manual' ? 'manual' : 'auto',
    iterate: boolAttr(calcPr, 'iterate', DEFAULT_CALC.iterate),
    maxIterations:
      count !== undefined && count >= 1
        ? Math.min(32767, Math.trunc(count))
        : DEFAULT_CALC.maxIterations,
    maxChange: delta !== undefined && delta >= 0 ? delta : DEFAULT_CALC.maxChange,
  };
}

/**
 * A name Excel accepts for each sheet, in order: a name that is missing,
 * invalid or already taken (a file can say anything) gets `SheetN` or a
 * numbered variant instead.
 */
export function uniqueSheetNames(names: string[]): string[] {
  const taken = new Set<string>();
  return names.map((wanted, index) => {
    const base = isValidSheetName(wanted) ? wanted : `Sheet${String(index + 1)}`;
    let name = base;
    for (let n = 2; taken.has(name.toUpperCase()); n++) {
      const suffix = ` (${String(n)})`;
      name = base.slice(0, 31 - suffix.length) + suffix;
    }
    taken.add(name.toUpperCase());
    return name;
  });
}
