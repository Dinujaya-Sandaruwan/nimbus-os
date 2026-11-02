import { List, ListOrdered } from 'lucide-react';
import { useMemo } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';

import {
  listKind,
  removeList,
  selectionList,
  setListLevel,
  type ListKind,
} from '../../shared/editor/lists';
import { activeEditor, openDialog, useSwatch, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import type { NumLevel } from '../../shared/model/types';

import { BULLET_FORMAT_DIALOG, NUMBER_FORMAT_DIALOG } from './formats';
import { choiceCommand, documentChoices, LIBRARIES } from './library';
import { ListLibrary } from './ListLibrary';
import { MultilevelButton } from './MultilevelButton';
import { numberedItem, SET_VALUE_DIALOG } from './renumber';

const BUTTONS: Record<
  ListKind,
  { label: string; icon: typeof List; tip: string; swatch: string; fallback: string }
> = {
  bullet: {
    label: 'Bullets',
    icon: List,
    tip: 'Create a bulleted list.',
    swatch: 'bullets',
    fallback: 'disc',
  },
  number: {
    label: 'Numbering',
    icon: ListOrdered,
    tip: 'Create a numbered list.',
    swatch: 'numbering',
    fallback: 'decimal',
  },
};

/** Home ▸ Paragraph ▸ Bullets or Numbering: a split button over its library. */
function ListButton({ kind }: { kind: ListKind }) {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const { label, icon: Icon, tip, swatch, fallback } = BUTTONS[kind];
  const [pen, setPen] = useSwatch(swatch, fallback);
  const current = useMemo(() => selectionList(editor), [editor]);
  const numbered = useMemo(() => numberedItem(editor) !== null, [editor]);
  const { numbering } = docAttrs(editor.doc);
  const used = useMemo(() => documentChoices(numbering, kind), [numbering, kind]);
  const at = current?.levels[current.level ?? 0];
  const library = LIBRARIES[kind];
  const first = (library.find((choice) => choice.id === pen) ?? library[0])?.level;

  const pick = (level: NumLevel | null) => {
    if (!level) return run(removeList);
    const id = library.find((choice) => choice.level === level)?.id;
    if (id) setPen(id);
    return run(choiceCommand(level));
  };

  return (
    <RibbonButton
      label={label}
      icon={<Icon size={16} />}
      tip={tip}
      pressed={!!at && listKind(at) === kind}
      split
      onClick={() => first && (at ? pick(listKind(at) === kind ? null : first) : pick(first))}
      panel={(close) => {
        const open = (dialog: string) => () => {
          close();
          run(openDialog(dialog), false);
        };
        return (
          <ListLibrary
            kind={kind}
            current={current}
            used={used}
            onPick={(level) => {
              close();
              pick(level);
            }}
            onLevel={(level) => {
              close();
              run(setListLevel(level));
            }}
            onDefine={open(kind === 'number' ? NUMBER_FORMAT_DIALOG : BULLET_FORMAT_DIALOG)}
            onSetValue={kind !== 'number' ? undefined : numbered ? open(SET_VALUE_DIALOG) : null}
          />
        );
      }}
    />
  );
}

/** The list buttons at the head of Home ▸ Paragraph. */
export function ListButtons() {
  return (
    <>
      <ListButton kind="bullet" />
      <ListButton kind="number" />
      <MultilevelButton />
    </>
  );
}
