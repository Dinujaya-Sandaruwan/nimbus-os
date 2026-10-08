import { DecimalsArrowLeft, DecimalsArrowRight, DollarSign, Percent } from 'lucide-react';

import { ComboBox, type ComboSection } from '@/components/office/ComboBox';
import { RibbonButton } from '@/components/office/RibbonButton';
import { Row, RibbonGroup, Rows } from '@/components/office/RibbonGroup';
import type { MenuEntry } from '@/shell/menu/types';

import { formatValue } from '../../shared/format/numberFormat';
import {
  ACCOUNTING_STYLE,
  COMMA_STYLE,
  NUMBER_FORMAT_MENU,
  PERCENT_STYLE,
} from '../../shared/format/numberGroup';
import { getValue } from '../../shared/model/cells';
import { activeSheetOf, useSheets, useSheetsStore, type Sheets } from '../../shared/store/store';

import { activeStyle, setNumberFormat, stepDecimals } from './cellFormat';
import { openFormatCells } from './cells/formatCells';

import { CURRENCIES, formatCategoryLabel, typedFormat } from './formatLists';

// The list's last entry, which opens Format Cells rather than being a format.
const MORE_FORMATS = '\u0000more';

const activeValue = (state: Sheets) =>
  getValue(activeSheetOf(state), state.selection.active.row, state.selection.active.col);

/** Home ▸ Number: how the selected cells show their numbers. */
export function NumberGroup() {
  const store = useSheetsStore();
  const style = useSheets(activeStyle);
  const value = useSheets(activeValue);
  const date1904 = useSheets((state) => state.engine.workbook.date1904);

  // Each choice shows the active cell's value through it, as Excel's list does.
  const sections = (): ComboSection[] => [
    {
      options: NUMBER_FORMAT_MENU.map((entry) => ({
        value: entry.code,
        text: entry.label,
        hint:
          value === null
            ? undefined
            : formatValue(value, entry.code, { dateSystem: date1904 ? 1904 : 1900 }).text,
        selected: style.numFmt === entry.code,
      })),
    },
    { options: [{ value: MORE_FORMATS, text: 'More Number Formats...' }] },
  ];
  const currencyMenu = (): MenuEntry[] =>
    CURRENCIES.map(([label, code]) => ({
      label,
      onSelect: () => setNumberFormat(store, code),
    }));

  return (
    <RibbonGroup
      label="Number"
      launcher={{ label: 'Number Format', onClick: () => openFormatCells(store, 'number') }}
    >
      <Rows>
        <Row>
          <ComboBox
            label="Number Format"
            value={formatCategoryLabel(style.numFmt)}
            width={110}
            tip="Choose the format for your cells, such as percentage, currency, date or time."
            sections={sections}
            onPick={(code) => {
              if (code === MORE_FORMATS) openFormatCells(store, 'number');
              else setNumberFormat(store, code);
            }}
            onCommit={(text) => {
              const code = typedFormat(text);
              if (code) setNumberFormat(store, code);
            }}
            onDone={() => store.getState().focus()}
          />
        </Row>
        <Row>
          <RibbonButton
            label="Accounting Number Format"
            icon={<DollarSign size={16} />}
            tip="Format as dollars, or pick another currency."
            split
            menu={currencyMenu}
            onClick={() => setNumberFormat(store, ACCOUNTING_STYLE)}
          />
          <RibbonButton
            label="Percent Style"
            icon={<Percent size={16} />}
            keys="Ctrl+Shift+%"
            tip="Format as a percent."
            onClick={() => setNumberFormat(store, PERCENT_STYLE)}
          />
          <RibbonButton
            label="Comma Style"
            icon={<span aria-hidden>,</span>}
            tip="Format with a thousands separator."
            onClick={() => setNumberFormat(store, COMMA_STYLE)}
          />
          <RibbonButton
            label="Increase Decimal"
            icon={<DecimalsArrowRight size={16} />}
            tip="Show more decimal places for a more precise value."
            onClick={() => stepDecimals(store, 1)}
          />
          <RibbonButton
            label="Decrease Decimal"
            icon={<DecimalsArrowLeft size={16} />}
            tip="Show fewer decimal places."
            onClick={() => stepDecimals(store, -1)}
          />
        </Row>
      </Rows>
    </RibbonGroup>
  );
}
