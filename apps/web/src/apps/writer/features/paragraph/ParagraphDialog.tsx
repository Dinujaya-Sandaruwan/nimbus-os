import { useMemo, useState } from 'react';

import {
  selectionPara,
  setPara,
  type ParaKey,
  type ParaPatch,
} from '../../shared/editor/paragraph';
import { activeEditor, openDialog, useWriter } from '../../shared/editor/store';
import type { Align, ParaProps } from '../../shared/model/types';
import {
  defaultUnit,
  formatLength,
  parseLength,
  PT_PER_CM,
  PT_PER_INCH,
  type MeasureUnit,
} from '../../shared/model/units';
import { Dialog, DialogButton } from '../../shared/ui/Dialog';
import { Check, Section, Select } from '../../shared/ui/DialogFields';
import { SpinField } from '../../shared/ui/SpinField';

import {
  firstFor,
  LINE_KINDS,
  lineFor,
  lineKind,
  OUTLINE_LEVELS,
  specialOf,
  SPECIALS,
  type LineKind,
  type Special,
} from './dialog';
import styles from './ParagraphDialog.module.css';
import { ParagraphPreview } from './ParagraphPreview';
import { TABS_DIALOG } from './tabsDialog';

const TABS = [
  { id: 'indents', label: 'Indents and Spacing' },
  { id: 'breaks', label: 'Line and Page Breaks' },
] as const;

const ALIGNMENTS: readonly (readonly [Align, string])[] = [
  ['left', 'Left'],
  ['center', 'Centered'],
  ['right', 'Right'],
  ['justify', 'Justified'],
];

/** How far one click of an indent's arrows moves it, in points. */
const INDENT_STEP: Record<MeasureUnit, number> = {
  in: PT_PER_INCH / 10,
  cm: PT_PER_CM / 10,
  mm: PT_PER_CM / 10,
  pt: 1,
  pi: 12,
};

/** Word's limits: indents from -11" to 22", spacing to 1584 pt. */
const MAX_INDENT = 22 * PT_PER_INCH;
const MIN_INDENT = -11 * PT_PER_INCH;
const MAX_SPACE = 1584;

const points = (value: number) => `${Number(value.toFixed(1))} pt`;
const lines = (value: number) => String(Number(value.toFixed(2)));
const parseLines = (text: string) => {
  const value = Number(
    text
      .trim()
      .replace(',', '.')
      .replace(/\s*li(nes?)?$/i, ''),
  );
  return text.trim() && Number.isFinite(value) ? value : null;
};

/** Home ▸ Paragraph ▸ Paragraph Settings: every paragraph setting at once. */
export function ParagraphDialog({ onClose }: { onClose: () => void }) {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const current = useMemo(() => selectionPara(editor, true), [editor]);
  const [unit] = useState(() => defaultUnit());
  const [tab, setTab] = useState<string>('indents');
  const [draft, setDraft] = useState<ParaPatch>({});

  const value = <K extends ParaKey>(key: K): ParaProps[K] | undefined =>
    key in draft ? (draft[key] ?? undefined) : current[key];
  const change = (patch: ParaPatch) => setDraft((previous) => ({ ...previous, ...patch }));
  const shown: ParaProps = { ...current };
  for (const [key, next] of Object.entries(draft)) {
    (shown as Record<string, unknown>)[key] = next ?? undefined;
  }

  const ok = () => {
    onClose();
    if (Object.keys(draft).length) run(setPara(draft));
  };

  // As in Word, Tabs… keeps what was changed here and goes on to the Tabs dialog.
  const tabs = () => {
    ok();
    run(openDialog(TABS_DIALOG), false);
  };

  const length = {
    format: (pt: number) => formatLength(pt, unit),
    parse: (text: string) => parseLength(text, unit),
  };
  const space = { format: points, parse: (text: string) => parseLength(text, 'pt') };

  const first = value('indentFirst');
  const special = specialOf(first);
  const kind = lineKind(shown);
  const byLines = kind === 'multiple';
  const level = value('outlineLevel');
  const check = (
    key: 'contextualSpacing' | 'widowControl' | 'keepNext' | 'keepLines' | 'pageBreakBefore',
  ) => ({
    checked: value(key),
    onChange: (on: boolean) => change({ [key]: on }),
  });

  return (
    <Dialog
      title="Paragraph"
      tabs={TABS}
      tab={tab}
      onTab={setTab}
      width={500}
      extra={<DialogButton onClick={tabs}>Tabs…</DialogButton>}
      onOk={ok}
      onCancel={onClose}
    >
      {tab === 'indents' ? (
        <div className={styles.page}>
          <Section title="General">
            <div className={styles.grid}>
              <Select
                label="Alignment:"
                value={value('align') ?? ''}
                options={ALIGNMENTS}
                onChange={(align) => change({ align: align as Align })}
              />
              <Select
                label="Outline level:"
                value={level === undefined ? 'body' : String(level)}
                options={OUTLINE_LEVELS}
                onChange={(next) => change({ outlineLevel: next === 'body' ? null : Number(next) })}
              />
            </div>
          </Section>
          <Section title="Indentation">
            <div className={styles.grid}>
              <SpinField
                label="Left:"
                value={value('indentLeft')}
                {...length}
                step={INDENT_STEP[unit]}
                min={MIN_INDENT}
                max={MAX_INDENT}
                onChange={(indentLeft) => change({ indentLeft })}
              />
              <SpinField
                label="Right:"
                value={value('indentRight')}
                {...length}
                step={INDENT_STEP[unit]}
                min={MIN_INDENT}
                max={MAX_INDENT}
                onChange={(indentRight) => change({ indentRight })}
              />
              <Select
                label="Special:"
                value={special}
                options={SPECIALS}
                onChange={(next) => change({ indentFirst: firstFor(next as Special, first ?? 0) })}
              />
              <SpinField
                label="By:"
                value={first === undefined ? undefined : Math.abs(first)}
                {...length}
                step={INDENT_STEP[unit]}
                min={0}
                max={MAX_INDENT}
                disabled={special === 'none' || special === ''}
                onChange={(by) =>
                  change({ indentFirst: firstFor(special || 'firstLine', by || 0) })
                }
              />
            </div>
          </Section>
          <Section title="Spacing">
            <div className={styles.grid}>
              <SpinField
                label="Before:"
                value={value('spaceBefore')}
                {...space}
                step={6}
                min={0}
                max={MAX_SPACE}
                onChange={(spaceBefore) => change({ spaceBefore })}
              />
              <SpinField
                label="After:"
                value={value('spaceAfter')}
                {...space}
                step={6}
                min={0}
                max={MAX_SPACE}
                onChange={(spaceAfter) => change({ spaceAfter })}
              />
              <Select
                label="Line spacing:"
                value={kind}
                options={LINE_KINDS}
                onChange={(next) => change(lineFor(next as LineKind, shown))}
              />
              <SpinField
                label="At:"
                value={shown.line}
                format={byLines ? lines : points}
                parse={byLines ? parseLines : space.parse}
                step={byLines ? 0.5 : 1}
                min={byLines ? 0.06 : 0.7}
                max={byLines ? 132 : MAX_SPACE}
                disabled={kind !== 'multiple' && kind !== 'atLeast' && kind !== 'exactly'}
                onChange={(line) => change({ line, lineRule: shown.lineRule ?? 'auto' })}
              />
            </div>
            <Check
              label="Don't add space between paragraphs of the same style"
              {...check('contextualSpacing')}
            />
          </Section>
        </div>
      ) : (
        <div className={styles.page}>
          <Section title="Pagination">
            <div className={styles.checks}>
              <Check label="Widow/Orphan control" {...check('widowControl')} />
              <Check label="Keep with next" {...check('keepNext')} />
              <Check label="Keep lines together" {...check('keepLines')} />
              <Check label="Page break before" {...check('pageBreakBefore')} />
            </div>
          </Section>
        </div>
      )}
      <Section title="Preview">
        <ParagraphPreview para={shown} />
      </Section>
    </Dialog>
  );
}
