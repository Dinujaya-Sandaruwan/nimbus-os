import type { DefinedName } from '../../../shared/model/workbook';
import { attr, boolAttr, kids, numAttr, textOf } from '../../../shared/ooxml/xml';

import { formulaFromFile } from './formulas';

/** The prefix Excel's own names carry in a file: `_xlnm.Print_Area`, `_xlnm.Print_Titles`. */
export const BUILTIN_NAME_PREFIX = '_xlnm.';

/**
 * workbook.xml's `<definedNames>`. Excel's own names (print areas, print
 * titles, filter ranges) are kept as names without their `_xlnm.` prefix,
 * which saving puts back. `sheetAt` gives the model sheet id for a
 * `localSheetId`, a position among all the workbook's sheets; names local
 * to a sheet Sheets left out (a chart sheet) are dropped with it.
 */
export function readDefinedNames(
  definedNames: Element | undefined,
  sheetAt: (index: number) => number | undefined,
): DefinedName[] {
  const names: DefinedName[] = [];
  const seen = new Set<string>();
  for (const node of kids(definedNames, 'definedName')) {
    let name = attr(node, 'name') ?? '';
    if (name.startsWith(BUILTIN_NAME_PREFIX)) name = name.slice(BUILTIN_NAME_PREFIX.length);
    const formula = formulaFromFile(textOf(node).trim());
    if (!name || !formula) continue;
    const local = numAttr(node, 'localSheetId');
    const scope = local === undefined ? undefined : sheetAt(local);
    if (local !== undefined && scope === undefined) continue;
    const key = `${String(scope ?? 0)}!${name.toUpperCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const entry: DefinedName = { name, formula };
    if (scope !== undefined) entry.scope = scope;
    const comment = attr(node, 'comment');
    if (comment) entry.comment = comment;
    if (boolAttr(node, 'hidden', false)) entry.hidden = true;
    names.push(entry);
  }
  return names;
}
