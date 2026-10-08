import type { GridGeometry } from '../../../shared/grid/contracts';
import { cellRange } from '../../../shared/model/address';
import { activeSheetOf, useSheets } from '../../../shared/store/store';
import { inputMessageFor } from '../logic/alerts';
import { ruleAt } from '../logic/check';

import { InputMessageTip } from './InputMessageTip';

/**
 * What Data Validation draws over the grid at the active cell: its rule's
 * input message. Hidden while the cell is scrolled out of sight.
 */
export function ValidationLayer({ geometry }: { geometry: GridGeometry }) {
  const sheet = useSheets(activeSheetOf);
  const active = useSheets((state) => state.selection.active);
  // The sheet object stays the same when its rules change; the revision says they may have.
  useSheets((state) => state.revision);
  const rule = ruleAt(sheet.validations, active.row, active.col);
  const message = inputMessageFor(rule);
  if (!message) return null;
  const cell = geometry.rect(cellRange(active.row, active.col));
  const { cells } = geometry;
  const shown =
    cell.left < cells.left + cells.width &&
    cell.top < cells.top + cells.height &&
    cell.left + cell.width > cells.left &&
    cell.top + cell.height > cells.top;
  if (!shown) return null;
  return (
    <InputMessageTip
      title={message.title}
      message={message.message}
      left={cell.left + cell.width / 2}
      top={cell.top + cell.height + 2}
    />
  );
}
