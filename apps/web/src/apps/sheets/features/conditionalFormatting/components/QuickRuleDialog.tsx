import { useEffect, useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import dialogStyles from '@/components/office/Dialog.module.css';
import { Field, Select } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';
import type { OfficeTheme } from '@/components/office/theme';

import type { RangeRef } from '../../../shared/model/address';
import type { CfRule, DiffFormat, TimePeriod } from '../../../shared/model/conditionalFormat';
import { PendingButton } from '../../../shared/ui/PendingButton';
import { QUICK_DIALOGS, quickRule, type QuickAnswers, type QuickKind } from '../logic/quick';
import { FORMAT_PRESETS } from '../logic/rules';

import { CfFormatDialog } from './CfFormatDialog';

const PERIODS: readonly (readonly [TimePeriod, string])[] = [
  ['yesterday', 'Yesterday'],
  ['today', 'Today'],
  ['tomorrow', 'Tomorrow'],
  ['last7Days', 'In the last 7 days'],
  ['lastWeek', 'Last week'],
  ['thisWeek', 'This week'],
  ['nextWeek', 'Next week'],
  ['lastMonth', 'Last month'],
  ['thisMonth', 'This month'],
  ['nextMonth', 'Next month'],
];

const CUSTOM = 'custom';

/**
 * A Highlight Cells Rules or Top/Bottom Rules dialog: a value or two and a
 * format, picked from Excel's presets or with Custom Format. `onPreview`
 * hears the rule as it changes, so the grid can show it before OK, and
 * undefined on Cancel.
 */
export function QuickRuleDialog({
  kind,
  ranges,
  theme,
  initial,
  onPreview,
  onApply,
  onCancel,
}: {
  kind: QuickKind;
  ranges: RangeRef[];
  theme: OfficeTheme;
  /** What the boxes start with: Excel fills in a value from the selection. */
  initial?: { a?: string; b?: string };
  onPreview?: (rule: CfRule | undefined) => void;
  onApply: (rule: CfRule) => unknown;
  onCancel: () => void;
}) {
  const id = useId();
  const { title, prompt } = QUICK_DIALOGS[kind];
  const [answers, setAnswers] = useState<QuickAnswers>({
    a: initial?.a ?? '',
    b: initial?.b ?? '',
    period: 'yesterday',
    unique: false,
    rank: 10,
  });
  const [preset, setPreset] = useState('0');
  const [custom, setCustom] = useState<DiffFormat>();
  const [editing, setEditing] = useState(false);
  const format =
    preset === CUSTOM ? (custom ?? {}) : (FORMAT_PRESETS[Number(preset)]?.format ?? {});
  const rule = quickRule(kind, answers, ranges, format);
  const percent = kind.endsWith('Percent');

  useEffect(() => {
    onPreview?.(rule);
    // The rule is rebuilt each render; previewing on what it's made from is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, answers, preset, custom]);

  const set = (patch: Partial<QuickAnswers>) => setAnswers((current) => ({ ...current, ...patch }));
  const ok = () => (rule ? onApply(rule) : undefined);
  const cancel = () => {
    onPreview?.(undefined);
    onCancel();
  };

  const box = (key: 'a' | 'b', label: string) => (
    <Field label={label} htmlFor={`${id}-${key}`}>
      <input
        id={`${id}-${key}`}
        className={dialogStyles.input}
        data-autofocus={key === 'a' || undefined}
        value={answers[key]}
        spellCheck={false}
        onChange={(event) => set({ [key]: event.target.value })}
      />
    </Field>
  );

  return (
    <>
      <Dialog
        title={title}
        width={440}
        onOk={ok}
        onCancel={cancel}
        buttons={
          <>
            <PendingButton primary disabled={!rule} onClick={ok}>
              OK
            </PendingButton>
            <PendingButton onClick={cancel}>Cancel</PendingButton>
          </>
        }
      >
        <div role="group" aria-label={prompt}>
          <div style={{ marginBottom: 8 }}>{prompt}</div>
          {(kind === 'greaterThan' ||
            kind === 'lessThan' ||
            kind === 'equal' ||
            kind === 'textContains') &&
            box('a', 'Value')}
          {kind === 'between' && (
            <>
              {box('a', 'From')}
              {box('b', 'and')}
            </>
          )}
          {kind === 'dateOccurring' && (
            <Select
              label="Period"
              value={answers.period}
              options={PERIODS}
              onChange={(value) => set({ period: value as TimePeriod })}
            />
          )}
          {kind === 'duplicateValues' && (
            <Select
              label="Values"
              value={answers.unique ? 'unique' : 'duplicate'}
              options={[
                ['duplicate', 'Duplicate'],
                ['unique', 'Unique'],
              ]}
              onChange={(value) => set({ unique: value === 'unique' })}
            />
          )}
          {(kind === 'top' ||
            kind === 'topPercent' ||
            kind === 'bottom' ||
            kind === 'bottomPercent') && (
            <SpinField
              label={percent ? 'Percent' : 'Items'}
              value={answers.rank}
              format={(value) => (percent ? `${String(value)}%` : String(value))}
              parse={(text) => {
                const value = Number.parseInt(text, 10);
                return Number.isFinite(value) ? value : null;
              }}
              step={1}
              min={1}
              max={percent ? 100 : 1000}
              onChange={(rank) => set({ rank })}
            />
          )}
          {(kind === 'aboveAverage' || kind === 'belowAverage') && (
            <div>For the selected range</div>
          )}
          <Select
            label="with"
            value={preset}
            options={[
              ...FORMAT_PRESETS.map((item, i) => [String(i), item.label] as const),
              [CUSTOM, 'Custom Format...'],
            ]}
            onChange={(value) => {
              setPreset(value);
              if (value === CUSTOM) setEditing(true);
            }}
          />
        </div>
      </Dialog>
      {editing && (
        <CfFormatDialog
          format={custom}
          theme={theme}
          onOk={(picked) => {
            setCustom(picked);
            setEditing(false);
          }}
          onCancel={() => {
            setEditing(false);
            if (!custom) setPreset('0');
          }}
        />
      )}
    </>
  );
}
