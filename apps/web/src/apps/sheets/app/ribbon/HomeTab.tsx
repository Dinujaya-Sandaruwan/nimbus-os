import type { ReactNode } from 'react';

import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';

/**
 * Home, in Excel's order. Features pass in their groups and buttons, so
 * this file never imports them.
 */
export function HomeTab({
  format,
  paste,
  cutCopy,
  formatPainter,
  conditionalFormatting,
  formatAsTable,
  cellStyles,
  cellsInsert,
  cellsDelete,
  cellsFormat,
  autoSum,
  fill,
  clear,
  sortFilter,
  findSelect,
}: {
  /** The Font, Alignment and Number groups. */
  format: ReactNode;
  /** The Paste button, then Cut and Copy, then the Format Painter. */
  paste: ReactNode;
  cutCopy: ReactNode;
  formatPainter: ReactNode;
  /** Styles: Conditional Formatting, Format as Table and Cell Styles. */
  conditionalFormatting: ReactNode;
  formatAsTable: ReactNode;
  cellStyles: ReactNode;
  /** Insert, Delete and Format in the Cells group. */
  cellsInsert: ReactNode;
  cellsDelete: ReactNode;
  cellsFormat: ReactNode;
  /** Editing's stacked AutoSum, Fill and Clear, then Sort & Filter and Find & Select. */
  autoSum: ReactNode;
  fill: ReactNode;
  clear: ReactNode;
  sortFilter: ReactNode;
  findSelect: ReactNode;
}) {
  return (
    <>
      <RibbonGroup label="Clipboard">
        {paste}
        <Rows>
          {cutCopy}
          {formatPainter}
        </Rows>
      </RibbonGroup>
      {format}
      <RibbonGroup label="Styles">
        {conditionalFormatting}
        {formatAsTable}
        {cellStyles}
      </RibbonGroup>
      <RibbonGroup label="Cells">
        {cellsInsert}
        {cellsDelete}
        {cellsFormat}
      </RibbonGroup>
      <RibbonGroup label="Editing">
        <Rows>
          {autoSum}
          {fill}
          {clear}
        </Rows>
        {sortFilter}
        {findSelect}
      </RibbonGroup>
    </>
  );
}
