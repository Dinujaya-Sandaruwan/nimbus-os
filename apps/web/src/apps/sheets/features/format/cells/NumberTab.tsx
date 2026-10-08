import { useState } from 'react';

import { Check, Field, Select } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';
import kit from '@/components/office/Dialog.module.css';

import {
  buildFormat,
  CURRENCY_SYMBOLS,
  CUSTOM_FORMATS,
  detectFormat,
  FORMAT_CATEGORIES,
  FORMAT_TYPES,
  MAX_DECIMALS,
  NEGATIVE_STYLES,
  type FormatCategory,
  type FormatChoice,
  type NegativeStyle,
} from '../../../shared/format/catalog';
import { formatValue } from '../../../shared/format/numberFormat';
import { useSheets } from '../../../shared/store/store';

import styles from './FormatCells.module.css';
import type { TabProps } from './formatCells';
import { PickList } from './PickList';

/** What each category says about itself under its controls, in Excel's words. */
const NOTES: Partial<Record<FormatCategory, string>> = {
  general: 'General format cells have no specific number format.',
  number:
    'Number is used for general display of numbers. Currency and Accounting offer specialized formatting for monetary value.',
  currency:
    'Currency formats are used for general monetary values. Use Accounting formats to align decimal points in a column.',
  accounting: 'Accounting formats line up the currency symbols and decimal points in a column.',
  date: 'Date formats display date and time serial numbers as date values. Date formats that begin with an asterisk (*) respond to changes in regional date and time settings that are specified for the operating system. Formats without an asterisk are not affected by operating system settings.',
  time: 'Time formats display date and time serial numbers as time values. Time formats that begin with an asterisk (*) respond to changes in regional date and time settings that are specified for the operating system. Formats without an asterisk are not affected by operating system settings.',
  percentage:
    'Percentage formats multiply the cell value by 100 and displays the result with a percent symbol.',
  text: 'Text format cells are treated as text even when a number is in the cell. The cell is displayed exactly as entered.',
  special: 'Special formats are useful for tracking list and database values.',
  custom: 'Type the number format code, using one of the existing codes as a starting point.',
};

const decimalsOf = (choice: FormatChoice) => ('decimals' in choice ? choice.decimals : 2);

/** The choice a category opens on, keeping the decimals of the one before as Excel does. */
function choiceFor(category: FormatCategory, from: FormatChoice, code: string): FormatChoice {
  const decimals = decimalsOf(from);
  const symbol = 'symbol' in from ? from.symbol : '$';
  switch (category) {
    case 'general':
    case 'text':
      return { category };
    case 'number':
      return { category, decimals, thousands: false, negative: 0 };
    case 'currency':
      return { category, decimals, symbol, negative: 0 };
    case 'accounting':
      return { category, decimals, symbol };
    case 'percentage':
    case 'scientific':
      return { category, decimals };
    case 'custom':
      return { category, code };
    default:
      return { category, code: FORMAT_TYPES[category][0]?.code ?? 'General' };
  }
}

const SYMBOL_OPTIONS = CURRENCY_SYMBOLS.map(({ label, code }) => [code, label] as const);

/** Format Cells ▸ Number: how the cells show numbers, dates and text. */
export function NumberTab({
  style,
  mixed,
  change,
  value,
  onDeleteFormat,
}: TabProps & {
  value: number | string | boolean | null;
  /** Takes a format the workbook added out of the Custom list. */
  onDeleteFormat?: (code: string) => void;
}) {
  const date1904 = useSheets((state) => state.engine.workbook.date1904);
  const table = useSheets((state) => state.engine.workbook.styles);
  const code = mixed('numFmt') ? 'General' : style.numFmt;
  // The category stays as picked even when its code reads as another, as Custom's codes do.
  const [category, setCategory] = useState<FormatCategory>(() => detectFormat(code).category);
  const [deleted, setDeleted] = useState<string[]>([]);
  const detected = detectFormat(code);
  const choice: FormatChoice =
    detected.category === category ? detected : choiceFor(category, detected, code);

  const show = (
    format: string,
    of: number | string | boolean | null = value,
  ): { text: string; color?: string } =>
    of === null ? { text: '' } : formatValue(of, format, { dateSystem: date1904 ? 1904 : 1900 });
  const pick = (next: FormatChoice) => change({ numFmt: buildFormat(next) });
  const sample = show(buildFormat(choice));

  const decimals =
    'decimals' in choice ? (
      <SpinField
        label="Decimal places:"
        value={choice.decimals}
        format={String}
        parse={(text) => (/^\d+$/.test(text.trim()) ? Number(text) : null)}
        step={1}
        min={0}
        max={MAX_DECIMALS}
        onChange={(places) => pick({ ...choice, decimals: places })}
      />
    ) : null;

  const negatives =
    'negative' in choice ? (
      <Field label="Negative numbers:">
        <PickList
          label="Negative numbers"
          short
          value={String(choice.negative)}
          options={NEGATIVE_STYLES.map((negative) => {
            const shown = show(buildFormat({ ...choice, negative }), -1234.1);
            return {
              value: String(negative),
              text: shown.text,
              style: shown.color ? { color: shown.color } : undefined,
            };
          })}
          onPick={(negative) => pick({ ...choice, negative: Number(negative) as NegativeStyle })}
        />
      </Field>
    ) : null;

  const typeList = (kind: keyof typeof FORMAT_TYPES) => (
    <Field label="Type:">
      <PickList
        label="Type"
        value={'code' in choice ? choice.code : undefined}
        options={FORMAT_TYPES[kind].map((type) => ({ value: type.code, text: type.label }))}
        onPick={(picked) => pick({ category: kind, code: picked })}
      />
    </Field>
  );

  const locale = (
    <Select
      label="Locale (location):"
      value="en-US"
      options={[['en-US', 'English (United States)']]}
      onChange={() => undefined}
    />
  );

  const customCodes = () => {
    const added = new Set<string>();
    for (const each of table.styles)
      if (!CUSTOM_FORMATS.includes(each.numFmt)) added.add(each.numFmt);
    if (!CUSTOM_FORMATS.includes(code)) added.add(code);
    return [...CUSTOM_FORMATS, ...[...added].filter((each) => !deleted.includes(each))];
  };

  return (
    <div className={styles.columns}>
      <div className={`${styles.stack} ${styles.narrow}`}>
        <Field label="Category:">
          <PickList
            label="Category"
            value={category}
            options={FORMAT_CATEGORIES.map((each) => ({ value: each.id, text: each.label }))}
            onPick={(id) => {
              const next = id as FormatCategory;
              setCategory(next);
              pick(choiceFor(next, detected, code));
            }}
          />
        </Field>
      </div>
      <div className={styles.stack}>
        <Field label="Sample">
          <div
            className={styles.sample}
            data-testid="number-sample"
            style={'color' in sample && sample.color ? { color: sample.color } : undefined}
          >
            {sample.text}
          </div>
        </Field>
        {decimals}
        {choice.category === 'number' && (
          <Check
            label="Use 1000 Separator (,)"
            checked={choice.thousands}
            onChange={(thousands) => pick({ ...choice, thousands })}
          />
        )}
        {(choice.category === 'currency' || choice.category === 'accounting') && (
          <Select
            label="Symbol:"
            value={choice.symbol}
            options={SYMBOL_OPTIONS}
            onChange={(symbol) => pick({ ...choice, symbol })}
          />
        )}
        {negatives}
        {(choice.category === 'date' ||
          choice.category === 'time' ||
          choice.category === 'fraction' ||
          choice.category === 'special') &&
          typeList(choice.category)}
        {(choice.category === 'date' ||
          choice.category === 'time' ||
          choice.category === 'special') &&
          locale}
        {choice.category === 'custom' && (
          <>
            <Field label="Type:">
              <input
                className={kit.input}
                aria-label="Type"
                value={choice.code}
                spellCheck={false}
                onChange={(event) => pick({ category: 'custom', code: event.target.value })}
              />
            </Field>
            <PickList
              label="Format codes"
              short
              value={choice.code}
              options={customCodes().map((each) => ({ value: each, text: each }))}
              onPick={(picked) => pick({ category: 'custom', code: picked })}
            />
            <div>
              <button
                type="button"
                className={styles.button}
                disabled={CUSTOM_FORMATS.includes(choice.code)}
                onClick={() => {
                  setDeleted((current) => [...current, choice.code]);
                  onDeleteFormat?.(choice.code);
                  pick({ category: 'custom', code: 'General' });
                }}
              >
                Delete
              </button>
            </div>
          </>
        )}
        {NOTES[choice.category] && <p className={styles.note}>{NOTES[choice.category]}</p>}
      </div>
    </div>
  );
}
