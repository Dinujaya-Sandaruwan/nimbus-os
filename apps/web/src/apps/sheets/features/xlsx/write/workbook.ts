import { columnName, rangeToA1, sheetPrefix } from '../../../shared/model/address';
import type { DefinedName, Workbook } from '../../../shared/model/workbook';
import { inSchemaOrder, WORKBOOK_ORDER } from '../../../shared/ooxml/extension';
import { el, NS, part, text, type Markup } from '../../../shared/ooxml/xml';
import { BUILTIN_NAME_PREFIX } from '../read/names';

/** Excel's own names, which a file spells with `_xlnm.` in front. */
const BUILTIN_NAMES = new Set(
  [
    'Consolidate_Area',
    'Auto_Open',
    'Auto_Close',
    'Extract',
    'Database',
    'Criteria',
    'Print_Area',
    'Print_Titles',
    'Recorder',
    'Data_Form',
    'Auto_Activate',
    'Auto_Deactivate',
    'Sheet_Title',
    '_FilterDatabase',
  ].map((name) => name.toUpperCase()),
);

export const fileName = (name: string) =>
  BUILTIN_NAMES.has(name.toUpperCase()) ? BUILTIN_NAME_PREFIX + name : name;

export interface WorkbookWriteState {
  /** Each sheet's relationship id from the workbook part, in order. */
  sheetRels: string[];
  /** A name's or formula's text as the file stores it. */
  formula: (formula: string) => string;
  /** Excel should calculate everything when opening the file. */
  fullCalcOnLoad: boolean;
}

/**
 * Print areas and titles, which a sheet keeps in its page setup and Excel
 * keeps as names local to the sheet. A name the file came with stands.
 */
function printNames(workbook: Workbook): DefinedName[] {
  const names: DefinedName[] = [];
  for (const sheet of workbook.sheets) {
    const setup = sheet.pageSetup;
    if (!setup) continue;
    const prefix = sheetPrefix(sheet.name);
    const taken = (name: string) =>
      workbook.names.some((each) => each.scope === sheet.id && each.name === name);
    if (setup.printArea && !taken('Print_Area'))
      names.push({
        name: 'Print_Area',
        scope: sheet.id,
        formula: prefix + rangeToA1(setup.printArea, true),
      });
    const titles = [
      setup.titleCols &&
        `${prefix}$${columnName(setup.titleCols.first)}:$${columnName(setup.titleCols.last)}`,
      setup.titleRows &&
        `${prefix}$${String(setup.titleRows.first + 1)}:$${String(setup.titleRows.last + 1)}`,
    ].filter(Boolean);
    if (titles.length && !taken('Print_Titles'))
      names.push({ name: 'Print_Titles', scope: sheet.id, formula: titles.join(',') });
  }
  return names;
}

function definedNames(workbook: Workbook, state: WorkbookWriteState): Markup {
  const local = new Map(workbook.sheets.map((sheet, index) => [sheet.id, index]));
  const names = [...workbook.names, ...printNames(workbook)].filter(
    (name: DefinedName) => name.scope === undefined || local.has(name.scope),
  );
  return (
    names.length > 0 &&
    el(
      'definedNames',
      {},
      names.map((name) =>
        el(
          'definedName',
          {
            name: fileName(name.name),
            comment: name.comment === '' ? undefined : name.comment,
            localSheetId: name.scope === undefined ? undefined : local.get(name.scope),
            hidden: name.hidden ? 1 : undefined,
          },
          text(state.formula(name.formula)),
        ),
      ),
    )
  );
}

/** workbook.xml's own elements by name, which the part is assembled from in the schema's order. */
export function workbookElements(
  workbook: Workbook,
  state: WorkbookWriteState,
): Map<string, Markup> {
  // Excel wants a visible sheet in front, and at least one visible.
  const visible = workbook.sheets.map(
    (sheet, index) => sheet.visibility === 'visible' || index === 0,
  );
  const anyVisible = workbook.sheets.some((sheet) => sheet.visibility === 'visible');
  const shown = (index: number) =>
    anyVisible ? workbook.sheets[index]?.visibility === 'visible' : visible[index];
  const active = workbook.sheets.findIndex((sheet) => sheet.id === workbook.activeSheet);
  const activeTab = shown(active)
    ? active
    : Math.max(
        0,
        workbook.sheets.findIndex((_, index) => shown(index)),
      );
  const { calc } = workbook;
  return new Map<string, Markup>([
    [
      'fileVersion',
      el('fileVersion', { appName: 'xl', lastEdited: 7, lowestEdited: 7, rupBuild: 27328 }),
    ],
    [
      'workbookPr',
      el('workbookPr', {
        date1904: workbook.date1904 ? 1 : undefined,
        defaultThemeVersion: 166925,
      }),
    ],
    [
      'bookViews',
      el(
        'bookViews',
        {},
        el('workbookView', {
          xWindow: 0,
          yWindow: 0,
          windowWidth: 28800,
          windowHeight: 12300,
          activeTab: activeTab || undefined,
        }),
      ),
    ],
    [
      'sheets',
      el(
        'sheets',
        {},
        workbook.sheets.map((sheet, index) =>
          el('sheet', {
            name: sheet.name,
            sheetId: sheet.id,
            state: shown(index) ? undefined : sheet.visibility,
            'r:id': state.sheetRels[index],
          }),
        ),
      ),
    ],
    ['definedNames', definedNames(workbook, state)],
    [
      'calcPr',
      el('calcPr', {
        calcId: 191029,
        calcMode: calc.mode === 'manual' ? 'manual' : undefined,
        fullCalcOnLoad: state.fullCalcOnLoad ? 1 : undefined,
        iterate: calc.iterate ? 1 : undefined,
        iterateCount: calc.iterate && calc.maxIterations !== 100 ? calc.maxIterations : undefined,
        iterateDelta: calc.iterate && calc.maxChange !== 0.001 ? calc.maxChange : undefined,
      }),
    ],
  ]);
}

export function workbookPart(elements: ReadonlyMap<string, Markup>): string {
  return part(
    el('workbook', { xmlns: NS.main, 'xmlns:r': NS.r }, inSchemaOrder(WORKBOOK_ORDER, elements)),
  );
}
