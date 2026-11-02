import {
  ArrowDownToLine,
  ArrowUpDown,
  Brush,
  ClipboardPaste,
  Copy,
  Eraser,
  LayoutGrid,
  Paintbrush,
  Palette,
  Scissors,
  Search,
  Sigma,
  Table2,
  BetweenHorizontalStart,
  ListMinus,
  Rows3,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';

import { Stub } from './Stub';

/** Paste, Cut, Copy and the Format Painter. */
function ClipboardGroup({
  paste,
  cutCopy,
  formatPainter,
}: {
  paste?: ReactNode;
  cutCopy?: ReactNode;
  formatPainter?: ReactNode;
}) {
  return (
    <RibbonGroup label="Clipboard">
      {paste ?? <Stub label="Paste" icon={<ClipboardPaste size={26} />} size="large" />}
      <Rows>
        {cutCopy ?? (
          <>
            <Stub label="Cut" icon={<Scissors size={14} />} showLabel />
            <Stub label="Copy" icon={<Copy size={14} />} showLabel />
          </>
        )}
        {formatPainter ?? <Stub label="Format Painter" icon={<Paintbrush size={14} />} />}
      </Rows>
    </RibbonGroup>
  );
}

/** Conditional Formatting, Format as Table and Cell Styles. */
function StylesGroup({
  conditionalFormatting,
  formatAsTable,
}: {
  conditionalFormatting?: ReactNode;
  formatAsTable?: ReactNode;
}) {
  return (
    <RibbonGroup label="Styles">
      {conditionalFormatting ?? (
        <Stub label="Conditional Formatting" icon={<LayoutGrid size={22} />} size="large" />
      )}
      {formatAsTable ?? <Stub label="Format as Table" icon={<Table2 size={22} />} size="large" />}
      <Stub label="Cell Styles" icon={<Palette size={22} />} size="large" />
    </RibbonGroup>
  );
}

/** Insert, Delete and Format for cells, rows, columns and sheets. */
function CellsGroup({
  insert,
  remove,
  format,
}: {
  insert?: ReactNode;
  remove?: ReactNode;
  format?: ReactNode;
}) {
  return (
    <RibbonGroup label="Cells">
      {insert ?? <Stub label="Insert" icon={<BetweenHorizontalStart size={22} />} size="large" />}
      {remove ?? <Stub label="Delete" icon={<ListMinus size={22} />} size="large" />}
      {format ?? <Stub label="Format" icon={<Rows3 size={22} />} size="large" />}
    </RibbonGroup>
  );
}

/** AutoSum, Fill, Clear, Sort & Filter and Find & Select. */
export function EditingGroup({
  autoSum,
  fill,
  clear,
  sortFilter,
  findSelect,
}: {
  autoSum?: ReactNode;
  fill?: ReactNode;
  clear?: ReactNode;
  sortFilter?: ReactNode;
  findSelect?: ReactNode;
}) {
  return (
    <RibbonGroup label="Editing">
      <Rows>
        {autoSum ?? <Stub label="AutoSum" icon={<Sigma size={14} />} showLabel />}
        {fill ?? <Stub label="Fill" icon={<ArrowDownToLine size={14} />} showLabel />}
        {clear ?? <Stub label="Clear" icon={<Eraser size={14} />} showLabel />}
      </Rows>
      {sortFilter ?? <Stub label="Sort & Filter" icon={<ArrowUpDown size={22} />} size="large" />}
      {findSelect ?? <Stub label="Find & Select" icon={<Search size={22} />} size="large" />}
    </RibbonGroup>
  );
}

/** Placeholders for the Font, Alignment and Number groups until they're built. */
function FormatStubs() {
  return (
    <>
      <RibbonGroup label="Font">
        <Rows>
          <Row>
            <Stub label="Font" />
            <Stub label="Font Size" />
          </Row>
          <Row>
            <Stub label="Bold" icon={<Brush size={14} />} />
          </Row>
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Alignment">
        <Stub label="Wrap Text" />
      </RibbonGroup>
      <RibbonGroup label="Number">
        <Stub label="Number Format" />
      </RibbonGroup>
    </>
  );
}

/**
 * Home, in Excel's order. The groups features have built come in as
 * props; the rest are laid out greyed.
 */
export function HomeTab({
  format,
  autoSum,
  fill,
  clear,
  paste,
  cutCopy,
  formatPainter,
  cellsInsert,
  cellsDelete,
  cellsFormat,
  sortFilter,
  findSelect,
  conditionalFormatting,
  formatAsTable,
}: {
  /** The Font, Alignment and Number groups. */
  format?: ReactNode;
  autoSum?: ReactNode;
  fill?: ReactNode;
  clear?: ReactNode;
  /** The Paste button, and Cut and Copy. */
  paste?: ReactNode;
  cutCopy?: ReactNode;
  formatPainter?: ReactNode;
  /** Insert and Delete in the Cells group. */
  cellsInsert?: ReactNode;
  cellsDelete?: ReactNode;
  cellsFormat?: ReactNode;
  /** Editing's Sort & Filter menu. */
  sortFilter?: ReactNode;
  findSelect?: ReactNode;
  /** Styles' Conditional Formatting. */
  conditionalFormatting?: ReactNode;
  formatAsTable?: ReactNode;
}) {
  return (
    <>
      <ClipboardGroup paste={paste} cutCopy={cutCopy} formatPainter={formatPainter} />
      {format ?? <FormatStubs />}
      <StylesGroup conditionalFormatting={conditionalFormatting} formatAsTable={formatAsTable} />
      <CellsGroup insert={cellsInsert} remove={cellsDelete} format={cellsFormat} />
      <EditingGroup
        autoSum={autoSum}
        fill={fill}
        clear={clear}
        sortFilter={sortFilter}
        findSelect={findSelect}
      />
    </>
  );
}
