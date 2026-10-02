import type { XlsxExtension } from '../../shared/ooxml/extension';
import { readSortState, writeSortState } from '../../shared/ooxml/sortStateXml';

/**
 * The sheet's remembered sort in Excel files: the worksheet's own
 * `<sortState>`, which Excel writes after a Data > Sort outside a table or
 * AutoFilter (theirs live inside `<autoFilter>` and the table part).
 */
export const sortXlsx: XlsxExtension = {
  name: 'sort',
  worksheet: {
    sortState: {
      read: ([node], ctx) => {
        const state = node && readSortState(node, ctx.dxfs);
        if (state) ctx.sheet.sortState = state;
      },
      write: (ctx) => {
        const state = ctx.sheet.sortState;
        return state?.conditions.length ? writeSortState(state, ctx.addDxf) : undefined;
      },
    },
  },
};
