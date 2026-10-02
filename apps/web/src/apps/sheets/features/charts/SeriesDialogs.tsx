import { useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Check, Field, Radio } from '@/components/office/DialogFields';
import dialog from '@/components/office/Dialog.module.css';

import {
  isXYType,
  type ChartSeries,
  type ChartType,
  type EmptyCells,
} from '../../shared/model/charts';
import type { Workbook } from '../../shared/model/workbook';
import { dataText, nameText, readDataText, readNameText } from './selectData';
import styles from './SelectDataDialog.module.css';

/** A reference box with its label, and the error Excel gives when it doesn't read. */
export function RefField({
  label,
  value,
  onChange,
  invalid,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  invalid?: boolean;
  autoFocus?: boolean;
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <input
        id={id}
        className={dialog.input}
        value={value}
        spellCheck={false}
        aria-invalid={invalid || undefined}
        data-autofocus={autoFocus || undefined}
        onChange={(event) => onChange(event.target.value)}
        onFocus={(event) => event.target.select()}
      />
      {invalid && <span className={styles.error}>The reference is not valid.</span>}
    </Field>
  );
}

/**
 * Add or Edit Series: the series' name and values, and for X Y charts its
 * X values (and bubble sizes), each a reference or typed constants.
 */
export function EditSeriesDialog({
  workbook,
  sheet,
  type,
  series,
  onOk,
  onCancel,
}: {
  workbook: Workbook;
  /** The sheet unqualified references are read on. */
  sheet: string;
  type: ChartType;
  /** The series to edit; undefined adds one. */
  series?: ChartSeries;
  onOk: (series: ChartSeries) => void;
  onCancel: () => void;
}) {
  const xy = isXYType(type);
  const [name, setName] = useState(nameText(series?.name));
  const [values, setValues] = useState(series ? dataText(series.values) : '={1}');
  const [xValues, setXValues] = useState(dataText(series?.categories));
  const [sizes, setSizes] = useState(series ? dataText(series.bubbleSizes) : '={1}');
  const [tried, setTried] = useState(false);

  const read = (text: string) => (text.trim() ? readDataText(workbook, text, sheet) : undefined);
  const parsedValues = read(values);
  const parsedX = read(xValues);
  const parsedSizes = read(sizes);
  const bad = {
    values: !parsedValues,
    x: xValues.trim() !== '' && !parsedX,
    sizes: type === 'bubble' && !parsedSizes,
  };

  const ok = () => {
    setTried(true);
    if (!parsedValues || bad.x || bad.sizes) return;
    const {
      name: _name,
      values: _values,
      categories: _categories,
      bubbleSizes: _sizes,
      ...kept
    } = series ?? { values: parsedValues };
    const next: ChartSeries = { ...kept, values: parsedValues };
    const typed = readNameText(workbook, name, sheet);
    if (typed) next.name = typed;
    if (parsedX) next.categories = parsedX;
    else if (series?.categories && !xy) next.categories = series.categories;
    if (type === 'bubble' && parsedSizes) next.bubbleSizes = parsedSizes;
    onOk(next);
  };

  return (
    <Dialog title="Edit Series" onOk={ok} onCancel={onCancel} width={360}>
      <RefField label="Series name:" value={name} onChange={setName} autoFocus />
      {xy && (
        <RefField
          label="Series X values:"
          value={xValues}
          onChange={setXValues}
          invalid={tried && bad.x}
        />
      )}
      <RefField
        label={xy ? 'Series Y values:' : 'Series values:'}
        value={values}
        onChange={setValues}
        invalid={tried && bad.values}
      />
      {type === 'bubble' && (
        <RefField
          label="Series bubble size:"
          value={sizes}
          onChange={setSizes}
          invalid={tried && bad.sizes}
        />
      )}
    </Dialog>
  );
}

/** Horizontal (Category) Axis Labels > Edit: the range the labels are read from. */
export function AxisLabelsDialog({
  workbook,
  sheet,
  categories,
  onOk,
  onCancel,
}: {
  workbook: Workbook;
  sheet: string;
  categories: ChartSeries['categories'];
  onOk: (categories: ChartSeries['categories']) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(dataText(categories));
  const [tried, setTried] = useState(false);
  const parsed = text.trim() ? readDataText(workbook, text, sheet) : undefined;
  const invalid = text.trim() !== '' && !parsed;
  return (
    <Dialog
      title="Axis Labels"
      onOk={() => {
        setTried(true);
        if (!invalid) onOk(parsed);
      }}
      onCancel={onCancel}
      width={340}
    >
      <RefField
        label="Axis label range:"
        value={text}
        onChange={setText}
        invalid={tried && invalid}
        autoFocus
      />
    </Dialog>
  );
}

/** Hidden and Empty Cell Settings: gaps, zero or a connecting line, and hidden data. */
export function HiddenCellsDialog({
  emptyCells,
  plotVisibleOnly,
  lineChart,
  onOk,
  onCancel,
}: {
  emptyCells: EmptyCells;
  plotVisibleOnly: boolean;
  /** Connect data points with line applies only to lines, scatter and radar. */
  lineChart: boolean;
  onOk: (settings: { emptyCells: EmptyCells; plotVisibleOnly: boolean }) => void;
  onCancel: () => void;
}) {
  const [empty, setEmpty] = useState(emptyCells);
  const [hidden, setHidden] = useState(!plotVisibleOnly);
  return (
    <Dialog
      title="Hidden and Empty Cell Settings"
      onOk={() => onOk({ emptyCells: empty, plotVisibleOnly: !hidden })}
      onCancel={onCancel}
      width={340}
    >
      <div className={styles.radios} role="radiogroup" aria-label="Show empty cells as">
        <span className={styles.caption}>Show empty cells as:</span>
        <Radio
          label="Gaps"
          name="empty"
          checked={empty === 'gap'}
          onChange={() => setEmpty('gap')}
        />
        <Radio
          label="Zero"
          name="empty"
          checked={empty === 'zero'}
          onChange={() => setEmpty('zero')}
        />
        <Radio
          label="Connect data points with line"
          name="empty"
          checked={empty === 'span'}
          disabled={!lineChart}
          onChange={() => setEmpty('span')}
        />
      </div>
      <Check label="Show data in hidden rows and columns" checked={hidden} onChange={setHidden} />
    </Dialog>
  );
}
