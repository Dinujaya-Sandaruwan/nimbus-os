import {
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ListIndentDecrease,
  ListIndentIncrease,
  MoveDiagonal,
  TableCellsMerge,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignStart,
  TextWrap,
} from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { Row, RibbonGroup, Rows } from '@/components/office/RibbonGroup';
import type { MenuEntry } from '@/shell/menu/types';

import { mergeAt } from '../../shared/model/sheet';
import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import {
  activeStyle,
  indent,
  ORIENTATIONS,
  toggleAlign,
  toggleRotation,
  toggleVerticalAlign,
  toggleWrap,
} from './cellFormat';
import { openFormatCells } from './cells/formatCells';
import { MERGE_KINDS, mergeOrAsk } from './merge';

/** Home ▸ Alignment: where text sits in its cells, which way it runs, wrapping and merging. */
export function AlignmentGroup() {
  const store = useSheetsStore();
  const style = useSheets(activeStyle);
  const merged = useSheets(
    (state) =>
      mergeAt(activeSheetOf(state), state.selection.active.row, state.selection.active.col) !==
      undefined,
  );

  const orientationMenu = (): MenuEntry[] => [
    ...ORIENTATIONS.map(([rotation, label]) => ({
      label,
      checked: style.rotation === rotation,
      onSelect: () => toggleRotation(store, rotation),
    })),
    { type: 'separator' },
    { label: 'Format Cell Alignment', onSelect: () => openFormatCells(store, 'alignment') },
  ];
  const mergeMenu = (): MenuEntry[] =>
    MERGE_KINDS.map(([kind, label]) => ({ label, onSelect: () => mergeOrAsk(store, kind) }));

  return (
    <RibbonGroup
      label="Alignment"
      launcher={{
        label: 'Alignment Settings',
        onClick: () => openFormatCells(store, 'alignment'),
      }}
    >
      <Rows>
        <Row>
          <RibbonButton
            label="Top Align"
            icon={<AlignVerticalJustifyStart size={16} />}
            tip="Align text to the top."
            pressed={style.vAlign === 'top'}
            onClick={() => toggleVerticalAlign(store, 'top')}
          />
          <RibbonButton
            label="Middle Align"
            icon={<AlignVerticalJustifyCenter size={16} />}
            tip="Align text so that it is centered between the top and bottom of the cell."
            pressed={style.vAlign === 'center'}
            onClick={() => toggleVerticalAlign(store, 'center')}
          />
          <RibbonButton
            label="Bottom Align"
            icon={<AlignVerticalJustifyEnd size={16} />}
            tip="Align text to the bottom."
            pressed={style.vAlign === 'bottom'}
            onClick={() => toggleVerticalAlign(store, 'bottom')}
          />
          <RibbonButton
            label="Orientation"
            icon={<MoveDiagonal size={16} />}
            tip="Rotate your text diagonally or vertically."
            pressed={style.rotation !== 0}
            menu={orientationMenu}
          />
          <RibbonButton
            label="Wrap Text"
            icon={<TextWrap size={16} />}
            showLabel
            tip="Wrap extra-long text into multiple lines so you can see all of it."
            pressed={style.wrap}
            onClick={() => toggleWrap(store)}
          />
        </Row>
        <Row>
          <RibbonButton
            label="Align Left"
            icon={<TextAlignStart size={16} />}
            tip="Align your content to the left."
            pressed={style.hAlign === 'left'}
            onClick={() => toggleAlign(store, 'left')}
          />
          <RibbonButton
            label="Center"
            icon={<TextAlignCenter size={16} />}
            tip="Center your content."
            pressed={style.hAlign === 'center'}
            onClick={() => toggleAlign(store, 'center')}
          />
          <RibbonButton
            label="Align Right"
            icon={<TextAlignEnd size={16} />}
            tip="Align your content to the right."
            pressed={style.hAlign === 'right'}
            onClick={() => toggleAlign(store, 'right')}
          />
          <RibbonButton
            label="Decrease Indent"
            icon={<ListIndentDecrease size={16} />}
            tip="Move your content closer to the cell border."
            onClick={() => indent(store, -1)}
          />
          <RibbonButton
            label="Increase Indent"
            icon={<ListIndentIncrease size={16} />}
            tip="Move your content farther away from the cell border."
            onClick={() => indent(store, 1)}
          />
          <RibbonButton
            label="Merge & Center"
            icon={<TableCellsMerge size={16} />}
            showLabel
            tip="Combine and center the contents of the selected cells in a new larger cell."
            pressed={merged}
            split
            menu={mergeMenu}
            onClick={() => mergeOrAsk(store, 'center')}
          />
        </Row>
      </Rows>
    </RibbonGroup>
  );
}
