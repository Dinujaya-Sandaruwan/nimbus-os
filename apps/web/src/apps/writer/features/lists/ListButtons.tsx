import { List, ListOrdered } from 'lucide-react';
import { useMemo } from 'react';

import {
  applyList,
  listKind,
  removeList,
  selectionList,
  setListLevel,
  type ListKind,
} from '../../shared/editor/lists';
import { openDialog, useSwatch, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import type { NumLevel } from '../../shared/model/types';
import { RibbonButton } from '../../shared/ui/RibbonButton';

import { choiceLevels, documentChoices, LIBRARIES } from './library';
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
  const editor = useWriter((state) => state.editor);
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
    // A list keeps its other levels when restyled, unless it changes kind.
    const restyle = !!at && listKind(at) === kind;
    return run(applyList(choiceLevels(level, restyle), !!at && !restyle));
  };

  return (
    <RibbonButton
      label={label}
      icon={<Icon size={16} />}
      tip={tip}
      pressed={!!at && listKind(at) === kind}
      split
      onClick={() => first && (at ? pick(listKind(at) === kind ? null : first) : pick(first))}
      panel={(close) => (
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
          onSetValue={
            kind !== 'number'
              ? undefined
              : numbered
                ? () => {
                    close();
                    run(openDialog(SET_VALUE_DIALOG), false);
                  }
                : null
          }
        />
      )}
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
