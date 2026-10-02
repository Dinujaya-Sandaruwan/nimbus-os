import { useEffect, useMemo, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Check, Radio, Section, Select } from '@/components/office/DialogFields';

import { activeEditor, useWriter } from '../../shared/editor/store';

import {
  guessType,
  sortFields,
  sortTarget,
  sortText,
  startsWithHeader,
  type SortKey,
  type SortOptions,
  type SortTarget,
  type SortType,
} from './sort';
import styles from './SortDialog.module.css';

const TYPES: readonly (readonly [SortType, string])[] = [
  ['text', 'Text'],
  ['number', 'Number'],
  ['date', 'Date'],
];

const KEY_TITLES = ['Sort by', 'Then by', 'Then by'];
const NONE = '-1';

type Separator = 'tab' | 'comma' | 'other';
const SEPARATORS: Record<Exclude<Separator, 'other'>, string> = { tab: '\t', comma: ',' };

interface Choice {
  /** Sort by and the two Then bys; null leaves one out. */
  keys: (SortKey | null)[];
  header: boolean;
  separator: Separator;
  /** The character Other splits at; Word offers a hyphen. */
  other: string;
  caseSensitive: boolean;
}

const splitAt = (choice: Choice) =>
  choice.separator === 'other' ? choice.other || '-' : SEPARATORS[choice.separator];

function firstChoice(target: SortTarget): Choice {
  const choice: Choice = {
    keys: [null, null, null],
    header: startsWithHeader(target),
    separator: 'tab',
    other: '-',
    caseSensitive: false,
  };
  const field = target.kind === 'rows' ? 1 : 0;
  const options = { keys: [], header: choice.header, separator: '\t', caseSensitive: false };
  choice.keys[0] = { field, type: guessType(target, options, field), descending: false };
  return choice;
}

/** One Sort by or Then by row: the field, its type and the direction. */
function KeyRow({
  index,
  sortKey,
  fields,
  disabled,
  onField,
  onChange,
}: {
  index: number;
  sortKey: SortKey | null;
  fields: { field: number; name: string }[];
  disabled: boolean;
  onField: (field: number | null) => void;
  onChange: (patch: Partial<SortKey>) => void;
}) {
  const title = KEY_TITLES[index] ?? 'Then by';
  const options = fields.map(({ field, name }) => [String(field), name] as const);
  const off = disabled || !sortKey;
  return (
    <div className={styles.key} role="group" aria-label={title}>
      <Select
        label={`${title}:`}
        value={sortKey ? String(sortKey.field) : NONE}
        options={index ? [[NONE, '(none)'], ...options] : options}
        disabled={disabled}
        onChange={(value) => onField(value === NONE ? null : Number(value))}
      />
      <Select
        label="Type:"
        value={sortKey?.type ?? 'text'}
        options={TYPES}
        disabled={off}
        onChange={(type) => onChange({ type: type as SortType })}
      />
      <div className={styles.order}>
        <Radio
          label="Ascending"
          name={`order-${index}`}
          checked={!sortKey?.descending}
          disabled={off}
          onChange={() => onChange({ descending: false })}
        />
        <Radio
          label="Descending"
          name={`order-${index}`}
          checked={!!sortKey?.descending}
          disabled={off}
          onChange={() => onChange({ descending: true })}
        />
      </div>
    </div>
  );
}

/**
 * Home ▸ Paragraph ▸ Sort: puts the selected paragraphs, or a table's
 * rows, in order by up to three keys.
 */
export function SortDialog({ onClose }: { onClose: () => void }) {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const target = useMemo(() => sortTarget(editor), [editor]);
  const [choice, setChoice] = useState<Choice | null>(() => target && firstChoice(target));

  useEffect(() => {
    if (!target) onClose();
  }, [target, onClose]);

  if (!target || !choice) return null;

  const separator = splitAt(choice);
  const fields = sortFields(target, { header: choice.header, separator });
  const options = (next: Choice): SortOptions => ({
    keys: next.keys.filter((key): key is SortKey => key !== null),
    header: next.header,
    separator: splitAt(next),
    caseSensitive: next.caseSensitive,
  });

  /** Keeps each key on a field the new split still has. */
  const update = (patch: Partial<Choice>) => {
    const next = { ...choice, ...patch };
    const known = new Set(
      sortFields(target, { ...next, separator: splitAt(next) }).map((f) => f.field),
    );
    const keys: (SortKey | null)[] = [];
    for (const [index, key] of next.keys.entries()) {
      // Then by needs fields, and the key before it.
      if (index && (known.size < 2 || !keys[index - 1])) keys.push(null);
      else if (!key || known.has(key.field)) keys.push(key);
      else keys.push(index ? null : { ...key, field: Math.min(...known) });
    }
    setChoice({ ...next, keys });
  };

  const setKey = (index: number, key: SortKey | null) =>
    update({ keys: choice.keys.map((old, at) => (at === index ? key : old)) });

  const pickField = (index: number, field: number | null) => {
    const descending = choice.keys[index]?.descending ?? false;
    const type = field === null ? 'text' : guessType(target, options(choice), field);
    setKey(index, field === null ? null : { field, type, descending });
  };

  const fielded = fields.length > 1;
  const rows = target.kind === 'rows';

  return (
    <Dialog
      title={rows ? 'Sort' : 'Sort Text'}
      width={460}
      onCancel={onClose}
      onOk={() => {
        run(sortText(options(choice)));
        onClose();
      }}
    >
      {choice.keys.map((key, index) => (
        <KeyRow
          key={index}
          index={index}
          sortKey={key}
          fields={fields}
          disabled={index > 0 && (!fielded || !choice.keys[index - 1])}
          onField={(field) => pickField(index, field)}
          onChange={(patch) => key && setKey(index, { ...key, ...patch })}
        />
      ))}
      <Section title="My list has">
        <div className={styles.inline}>
          <Radio
            label="Header row"
            name="header"
            checked={choice.header}
            onChange={() => update({ header: true })}
          />
          <Radio
            label="No header row"
            name="header"
            checked={!choice.header}
            onChange={() => update({ header: false })}
          />
        </div>
      </Section>
      <Section title="Options">
        {!rows && (
          <div className={styles.inline} role="radiogroup" aria-label="Separate fields at">
            <span>Separate fields at:</span>
            <Radio
              label="Tabs"
              name="separator"
              checked={choice.separator === 'tab'}
              onChange={() => update({ separator: 'tab' })}
            />
            <Radio
              label="Commas"
              name="separator"
              checked={choice.separator === 'comma'}
              onChange={() => update({ separator: 'comma' })}
            />
            <Radio
              label="Other:"
              name="separator"
              checked={choice.separator === 'other'}
              onChange={() => update({ separator: 'other' })}
            />
            <input
              className={styles.other}
              aria-label="Other separator"
              value={choice.other}
              maxLength={1}
              onChange={(event) => update({ other: event.target.value, separator: 'other' })}
            />
          </div>
        )}
        <Check
          label="Case sensitive"
          checked={choice.caseSensitive}
          onChange={(caseSensitive) => update({ caseSensitive })}
        />
      </Section>
    </Dialog>
  );
}
