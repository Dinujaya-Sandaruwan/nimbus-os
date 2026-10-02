import { useEffect, useId, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import fields from '@/components/office/Dialog.module.css';
import { Check, Field, Section, Select } from '@/components/office/DialogFields';

import { activeEditor, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import { displayName } from '../../shared/model/resolve';
import type { StyleDef } from '../../shared/model/types';

import {
  baseChoices,
  CHARACTER_BASE,
  describeDraft,
  draftFormat,
  draftOf,
  draftProblem,
  newDraft,
  nextChoices,
  saveStyle,
  type StyleDraft,
  type StyleKind,
} from './define';
import { owner } from './edit';
import styles from './StyleDialog.module.css';
import { StyleFormatting, StylePreview } from './StyleFormatting';

const KINDS: [StyleKind, string][] = [
  ['paragraph', 'Paragraph'],
  ['character', 'Character'],
  ['linked', 'Linked (paragraph and character)'],
];

/**
 * Word's Create New Style from Formatting, short until Modify… opens it
 * out, and its Modify Style, which the dialog's target names the style for.
 */
export function StyleDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const editor = useWriter(activeEditor);
  const target = useWriter((state) => state.dialogTarget);
  const run = useWriter((state) => state.run);
  const { styles: all, theme } = docAttrs(editor.doc);
  const [draft, setDraft] = useState<StyleDraft | null>(() =>
    target ? draftOf(all, target) : newDraft(editor),
  );
  const [full, setFull] = useState(target !== null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!draft) onClose();
  }, [draft, onClose]);

  if (!draft) return null;

  const character = draft.kind === 'character';
  const format = draftFormat(all, draft);
  const change = (patch: Partial<StyleDraft>) => setDraft({ ...draft, ...patch });
  const ok = () => {
    const found = draftProblem(all, draft, target);
    if (found) setProblem(found);
    else {
      onClose();
      run(saveStyle(draft, target));
    }
  };
  const setKind = (kind: StyleKind) => {
    const wasCharacter = draft.kind === 'character';
    if (kind === 'character' && !wasCharacter) change({ kind, basedOn: CHARACTER_BASE, next: '' });
    else if (kind !== 'character' && wasCharacter) change({ kind, basedOn: 'Normal' });
    else change({ kind });
  };

  const nameField = (
    <Field label="Name:" htmlFor={id}>
      <input
        id={id}
        className={fields.input}
        value={draft.name}
        data-autofocus
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          change({ name: event.target.value });
          setProblem(null);
        }}
      />
    </Field>
  );
  const alert = problem && (
    <div className={fields.note} role="alert">
      {problem}
    </div>
  );
  const title = target ? 'Modify Style' : 'Create New Style from Formatting';

  if (!full)
    return (
      <Dialog
        title={title}
        width={360}
        onOk={ok}
        onCancel={onClose}
        extra={<DialogButton onClick={() => setFull(true)}>Modify…</DialogButton>}
      >
        {nameField}
        {alert}
        <Field label={character ? 'Character style preview:' : 'Paragraph style preview:'}>
          <div className={styles.shortPreview} aria-label="Preview">
            <StylePreview
              theme={theme}
              para={format.para}
              run={format.run}
              character={character}
              text={draft.name.trim() || 'Style'}
            />
          </div>
        </Field>
      </Dialog>
    );

  const option = (style: StyleDef) => [style.id, displayName(style)] as const;
  const self = target ? (owner(all, target)?.id ?? target) : null;
  const bases = baseChoices(all, draft.kind, self);
  const nexts = nextChoices(all);

  return (
    <Dialog title={title} width={600} onOk={ok} onCancel={onClose}>
      <Section title="Properties">
        <div className={styles.properties}>
          {nameField}
          <Select
            label="Style type:"
            value={draft.kind}
            options={KINDS}
            disabled={target !== null}
            onChange={(kind) => setKind(kind as StyleKind)}
          />
          <Select
            label="Style based on:"
            value={draft.basedOn || '(none)'}
            options={[
              ...(character ? [] : [['(none)', '(no style)'] as const]),
              ...bases.map(option),
            ]}
            onChange={(basedOn) => change({ basedOn: basedOn === '(none)' ? '' : basedOn })}
          />
          <Select
            label="Style for following paragraph:"
            value={character ? '' : draft.next || '(self)'}
            options={[
              ['(self)', draft.name.trim() || 'This style'],
              ...nexts.filter((style) => style.id !== self).map(option),
            ]}
            disabled={character}
            onChange={(next) => change({ next: next === '(self)' ? '' : next })}
          />
        </div>
        {alert}
      </Section>
      <Section title="Formatting">
        <StyleFormatting
          theme={theme}
          para={format.para}
          run={format.run}
          character={character}
          onRun={(patch) => change({ run: { ...draft.run, ...patch } })}
          onPara={(patch) => change({ para: { ...draft.para, ...patch } })}
        />
        <StylePreview theme={theme} para={format.para} run={format.run} character={character} />
        <div className={styles.description} aria-label="Style description">
          {describeDraft(all, theme, draft).map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
      </Section>
      <Check
        label="Add to the Styles gallery"
        checked={draft.quick}
        onChange={(quick) => change({ quick })}
      />
    </Dialog>
  );
}
