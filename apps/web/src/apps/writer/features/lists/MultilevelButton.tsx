import { ListTree } from 'lucide-react';
import { useMemo, useState } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';

import {
  removeList,
  selectionList,
  setListLevel,
  type SelectionList,
} from '../../shared/editor/lists';
import { activeEditor, useWriter } from '../../shared/editor/store';
import type { NumLevel } from '../../shared/model/types';

import { ChangeLevelRow, LevelPicker } from './LevelPicker';
import styles from './ListLibrary.module.css';
import tiles from './MultilevelButton.module.css';
import {
  isStyleList,
  levelText,
  MULTILEVEL_LIBRARY,
  multilevelCommand,
  sameList,
} from './multilevel';

/** A list as Word's library draws it: its first three levels, stepping in. */
function Tile({
  levels,
  label,
  pressed,
  onClick,
}: {
  levels: NumLevel[] | null;
  label: string;
  pressed: boolean;
  onClick: () => void;
}) {
  const headings = !!levels && isStyleList(levels);
  return (
    <button
      type="button"
      className={tiles.tile}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      onClick={onClick}
    >
      {!levels ? (
        <span className={tiles.none}>None</span>
      ) : (
        [0, 1, 2].map((index) => (
          <span key={index} className={tiles.line} style={{ paddingLeft: index * 8 }}>
            <span className={tiles.marker}>{levelText(levels, index)}</span>
            {headings ? (
              <span className={tiles.heading}>Heading {index + 1}</span>
            ) : (
              <span className={styles.rule} />
            )}
          </span>
        ))
      )}
    </button>
  );
}

interface Props {
  current: SelectionList | null;
  /** A library list, or null for None. */
  onPick: (levels: NumLevel[] | null) => void;
  onCurrent: () => void;
  onLevel: (level: number) => void;
}

/**
 * The Multilevel List dropdown: the list the selection is in, the library
 * and Change List Level, shown in place since a nested popover would
 * close the dropdown.
 */
export function MultilevelLibrary({ current, onPick, onCurrent, onLevel }: Props) {
  const [view, setView] = useState<'library' | 'levels'>('library');

  if (view === 'levels' && current) {
    return <LevelPicker current={current} onBack={() => setView('library')} onLevel={onLevel} />;
  }

  return (
    <div className={`${styles.library} ${tiles.library}`}>
      {current && (
        <>
          <div className={styles.title}>Current List</div>
          <div className={tiles.grid}>
            <Tile levels={current.levels} label="Current List" pressed onClick={onCurrent} />
          </div>
        </>
      )}
      <div className={styles.title}>List Library</div>
      <div className={tiles.grid}>
        <Tile levels={null} label="None" pressed={!current} onClick={() => onPick(null)} />
        {MULTILEVEL_LIBRARY.map((choice) => (
          <Tile
            key={choice.id}
            levels={choice.levels}
            label={choice.label}
            pressed={!!current && sameList(current.levels, choice.levels)}
            onClick={() => onPick(choice.levels)}
          />
        ))}
      </div>
      <div className={styles.separator} />
      <ChangeLevelRow disabled={!current} onOpen={() => setView('levels')} />
    </div>
  );
}

/** Home ▸ Paragraph ▸ Multilevel List: whole lists, nine levels at a time. */
export function MultilevelButton() {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const current = useMemo(() => selectionList(editor), [editor]);

  return (
    <RibbonButton
      label="Multilevel List"
      icon={<ListTree size={16} />}
      tip="Create a multilevel list to organize items or create an outline."
      panel={(close) => (
        <MultilevelLibrary
          current={current}
          onCurrent={close}
          onPick={(levels) => {
            close();
            run(levels ? multilevelCommand(levels, !!current) : removeList);
          }}
          onLevel={(level) => {
            close();
            run(setListLevel(level));
          }}
        />
      )}
    />
  );
}
