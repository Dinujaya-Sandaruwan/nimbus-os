import type { RangeRef } from '../../shared/model/address';
import type { BorderEdge, BorderStyle, CellStyle } from '../../shared/model/styles';
import type { SheetsStore } from '../../shared/store/store';

/** The Borders button's menu, in Excel's order. */
export type BorderKind =
  | 'bottom'
  | 'top'
  | 'left'
  | 'right'
  | 'none'
  | 'all'
  | 'outside'
  | 'thickOutside'
  | 'bottomDouble'
  | 'thickBottom'
  | 'topBottom'
  | 'topThickBottom'
  | 'topDoubleBottom';

export const BORDER_KINDS: readonly [kind: BorderKind, label: string][] = [
  ['bottom', 'Bottom Border'],
  ['top', 'Top Border'],
  ['left', 'Left Border'],
  ['right', 'Right Border'],
  ['none', 'No Border'],
  ['all', 'All Borders'],
  ['outside', 'Outside Borders'],
  ['thickOutside', 'Thick Outside Borders'],
  ['bottomDouble', 'Bottom Double Border'],
  ['thickBottom', 'Thick Bottom Border'],
  ['topBottom', 'Top and Bottom Border'],
  ['topThickBottom', 'Top and Thick Bottom Border'],
  ['topDoubleBottom', 'Top and Double Bottom Border'],
];

type Side = 'top' | 'bottom' | 'left' | 'right';

const EDGE_KEYS: Record<Side, keyof CellStyle> = {
  top: 'borderTop',
  bottom: 'borderBottom',
  left: 'borderLeft',
  right: 'borderRight',
};

/** The sides each kind draws on the edge of the selection, and the line each takes. */
const OUTLINES: Partial<Record<BorderKind, Partial<Record<Side, BorderStyle>>>> = {
  bottom: { bottom: 'thin' },
  top: { top: 'thin' },
  left: { left: 'thin' },
  right: { right: 'thin' },
  outside: { top: 'thin', bottom: 'thin', left: 'thin', right: 'thin' },
  thickOutside: { top: 'thick', bottom: 'thick', left: 'thick', right: 'thick' },
  bottomDouble: { bottom: 'double' },
  thickBottom: { bottom: 'thick' },
  topBottom: { top: 'thin', bottom: 'thin' },
  topThickBottom: { top: 'thin', bottom: 'thick' },
  topDoubleBottom: { top: 'thin', bottom: 'double' },
};

/** Borders are drawn in Automatic, which Excel saves as black. */
const edge = (style: BorderStyle): BorderEdge => ({ style, color: '#000000' });

/** The row or column of `range` along one of its sides. */
function sideOf(range: RangeRef, side: Side): RangeRef {
  switch (side) {
    case 'top':
      return { ...range, bottom: range.top };
    case 'bottom':
      return { ...range, top: range.bottom };
    case 'left':
      return { ...range, right: range.left };
    case 'right':
      return { ...range, left: range.right };
  }
}

/** Draws one of the Borders menu's choices around or across every selected range. */
export function applyBorders(store: SheetsStore, kind: BorderKind): void {
  const { transact, activeSheet, selection } = store.getState();
  const label = BORDER_KINDS.find(([each]) => each === kind)?.[1] ?? 'Borders';
  transact(label, (tx) => {
    if (kind === 'none' || kind === 'all') {
      const line = kind === 'all' ? edge('thin') : null;
      tx.patchStyle(activeSheet, selection.ranges, {
        borderTop: line,
        borderBottom: line,
        borderLeft: line,
        borderRight: line,
        ...(kind === 'none' && { borderDiagonalUp: null, borderDiagonalDown: null }),
      });
      return;
    }
    const sides = OUTLINES[kind] ?? {};
    for (const [side, style] of Object.entries(sides) as [Side, BorderStyle][]) {
      const ranges = selection.ranges.map((range) => sideOf(range, side));
      tx.patchStyle(activeSheet, ranges, { [EDGE_KEYS[side]]: edge(style) });
    }
  });
}
