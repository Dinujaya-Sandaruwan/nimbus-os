import { useMemo } from 'react';

import { StaticCharts } from '../features/charts';
import { cfDecorator } from '../features/conditionalFormatting';
import { StaticCells } from '../features/grid/StaticCells';
import { StaticPictures } from '../features/pictures';
import type { PrintRegion } from '../features/print';
import { tableDecorator } from '../features/tables';
import { useSheetsStore } from '../shared/store/store';

/**
 * What a block of a printed page holds: cells as the grid draws them, with
 * their tables and conditional formats, and the charts over them.
 */
export function usePrintRegion(): PrintRegion {
  const store = useSheetsStore();
  return useMemo(() => {
    const decorators = [tableDecorator(store), cfDecorator(store)];
    const region: PrintRegion = ({ from, rows, cols }) => {
      const { workbook } = store.getState().engine;
      return (
        <>
          <StaticCells
            sheet={from.sheet}
            styles={workbook.styles}
            axes={from.axes}
            rows={rows}
            cols={cols}
            dateSystem={workbook.date1904 ? 1904 : 1900}
            decorators={decorators}
            gridlines={from.pages.setup.gridlines}
          />
          <StaticCharts
            sheet={from.sheet}
            workbook={workbook}
            axes={from.axes}
            rows={rows}
            cols={cols}
          />
          <StaticPictures sheet={from.sheet} axes={from.axes} rows={rows} cols={cols} />
        </>
      );
    };
    return region;
  }, [store]);
}
