import { readAutoFilter, writeAutoFilter } from '../../shared/ooxml/autoFilterXml';
import type { XlsxExtension } from '../../shared/ooxml/extension';
import { isFiltering } from '../../shared/model/filter';

/**
 * A sheet's AutoFilter in Excel files: the worksheet's `<autoFilter>`,
 * with each column's criteria and the sort chosen from the drop-downs.
 * Files keep the rows a filter hid as hidden rows, so on reading, the
 * hidden rows under a filtered header count as filtered out.
 */
export const filterXlsx: XlsxExtension = {
  name: 'filter',
  worksheet: {
    autoFilter: {
      read: ([node], ctx) => {
        const filter = node && readAutoFilter(node, ctx.dxfs);
        if (!filter) return;
        const { sheet } = ctx;
        sheet.autoFilter = filter;
        if (!isFiltering(filter)) return;
        const filtered = new Set<number>();
        for (const row of sheet.hiddenRows)
          if (row > filter.range.top && row <= filter.range.bottom) filtered.add(row);
        if (filtered.size) sheet.filteredRows = filtered;
      },
      write: (ctx) => {
        const filter = ctx.sheet.autoFilter;
        return filter ? writeAutoFilter(filter, ctx.addDxf) : undefined;
      },
    },
  },
};
