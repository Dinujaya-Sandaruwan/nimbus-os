import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

import { Dialog } from '@/components/office/Dialog';
import fieldStyles from '@/components/office/Dialog.module.css';
import { Check, Field, ListPicker, Select } from '@/components/office/DialogFields';

import { activeEditor, useWriter } from '../../shared/editor/store';
import { schema } from '../../shared/model/schema';

import {
  buildCode,
  DOC_PROPERTIES,
  FIELD_CATEGORIES,
  FIELDS,
  NUMBER_FORMATS,
  TEXT_FORMATS,
  type FieldInfo,
} from './catalog';
import styles from './FieldDialog.module.css';
import { fieldResult, insertField } from './fields';
import { DATE_PICTURES } from './picture';

export const FIELD_DIALOG = 'field';

const ALL = '(All)';

/** A list to choose one of, moved through with the arrow keys. */
function OptionList({
  label,
  options,
  value,
  onChange,
  onPick,
}: {
  label: string;
  options: readonly (readonly [value: string, text: string])[];
  value: string;
  onChange: (value: string) => void;
  /** A double-click: choose and go on, as OK. */
  onPick?: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const index = options.findIndex(([option]) => option === value);

  useLayoutEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = options[Math.min(options.length - 1, Math.max(0, index + step))];
    if (next) onChange(next[0]);
  };

  return (
    <Field label={label}>
      <div
        ref={list}
        className={`${fieldStyles.pickerList} ${styles.list}`}
        role="listbox"
        aria-label={label.replace(/:$/, '')}
        tabIndex={0}
        onKeyDown={onKeyDown}
      >
        {options.map(([option, text]) => (
          <div
            key={option}
            role="option"
            aria-selected={option === value}
            className={fieldStyles.pickerOption}
            onClick={() => onChange(option)}
            onDoubleClick={onPick}
          >
            {text}
          </div>
        ))}
      </div>
    </Field>
  );
}

/**
 * Insert ▸ Quick Parts ▸ Field: any field Writer works out, by category,
 * with its format, date picture or property, and what it will show.
 */
export function FieldDialog({ onClose }: { onClose: () => void }) {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const fileName = useWriter((state) => state.name);
  const [category, setCategory] = useState(ALL);
  const [name, setName] = useState(FIELDS[0]?.name ?? 'AUTHOR');
  const [format, setFormat] = useState('');
  const [picture, setPicture] = useState('');
  const [property, setProperty] = useState(DOC_PROPERTIES[0] ?? 'Author');
  const [preserve, setPreserve] = useState(true);

  const shown = FIELDS.filter((item) => category === ALL || item.category === category);
  const info: FieldInfo | undefined = FIELDS.find((item) => item.name === name);
  const kind = info?.kind ?? 'text';
  const code = buildCode({
    name,
    picture: kind === 'date' ? picture.trim() : undefined,
    format: kind === 'text' || kind === 'number' ? format : undefined,
    property: kind === 'property' ? property : undefined,
    preserve,
  });
  const context = { now: new Date(), fileName };
  const preview = fieldResult(
    editor,
    schema.nodes.field.create({ instr: code }),
    editor.selection.from,
    context,
  );

  const choose = (next: string) => {
    setName(next);
    setFormat('');
    setPicture('');
  };

  const ok = () => {
    run(insertField(code, context), false);
    onClose();
  };

  return (
    <Dialog title="Field" width={640} onOk={ok} onCancel={onClose}>
      <div className={styles.columns}>
        <section className={styles.column} aria-label="Please choose a field">
          <div className={styles.heading}>Please choose a field</div>
          <Select
            label="Categories:"
            value={category}
            options={[ALL, ...FIELD_CATEGORIES].map((item) => [item, item] as const)}
            onChange={(next) => {
              setCategory(next);
              const first = FIELDS.find((item) => next === ALL || item.category === next);
              if (first && !(next === ALL || info?.category === next)) choose(first.name);
            }}
          />
          <OptionList
            label="Field names:"
            options={shown.map((item) => [item.name, item.label] as const)}
            value={name}
            onChange={choose}
            onPick={ok}
          />
        </section>
        <section className={styles.column} aria-label="Field properties">
          <div className={styles.heading}>Field properties</div>
          {kind === 'date' ? (
            <ListPicker
              label="Date formats:"
              text={picture}
              options={DATE_PICTURES.map((item) => ({ value: item, text: item }))}
              onText={setPicture}
            />
          ) : kind === 'property' ? (
            <OptionList
              label="Property:"
              options={DOC_PROPERTIES.map((item) => [item, item] as const)}
              value={property}
              onChange={setProperty}
            />
          ) : (
            <OptionList
              label="Format:"
              options={kind === 'number' ? NUMBER_FORMATS : TEXT_FORMATS}
              value={format}
              onChange={setFormat}
            />
          )}
        </section>
        <section className={styles.column} aria-label="Field options">
          <div className={styles.heading}>Field options</div>
          <Check
            label="Preserve formatting during updates"
            checked={preserve}
            onChange={setPreserve}
          />
        </section>
      </div>
      <div className={styles.footer}>
        <div>
          <span className={styles.label}>Description:</span> {info?.description}
        </div>
        <div>
          <span className={styles.label}>Field code:</span> <code>{code}</code>
        </div>
        <div>
          <span className={styles.label}>Shows:</span> {preview?.length ? preview : '(nothing yet)'}
        </div>
      </div>
    </Dialog>
  );
}
