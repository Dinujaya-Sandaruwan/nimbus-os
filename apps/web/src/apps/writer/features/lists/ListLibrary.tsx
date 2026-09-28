import { useState } from 'react';

import { sameLevel, type ListKind, type SelectionList } from '../../shared/editor/lists';
import type { NumLevel } from '../../shared/model/types';

import { ChangeLevelRow, LevelPicker, Marker } from './LevelPicker';
import { currentFirst, LIBRARIES } from './library';
import styles from './ListLibrary.module.css';

const TITLES: Record<ListKind, { library: string; document: string; define: string }> = {
  bullet: {
    library: 'Bullet Library',
    document: 'Document Bullets',
    define: 'Define New Bullet…',
  },
  number: {
    library: 'Numbering Library',
    document: 'Document Numbering Formats',
    define: 'Define New Number Format…',
  },
};

interface Props {
  kind: ListKind;
  /** The list the selection is in, if it is all in one. */
  current: SelectionList | null;
  /** Markers the document already uses, as first levels. */
  used: NumLevel[];
  /** A marker, or null for None. */
  onPick: (first: NumLevel | null) => void;
  onLevel: (level: number) => void;
  /** Opens Define New Bullet or Define New Number Format. */
  onDefine?: () => void;
  /** Opens Set Numbering Value, or null when the selection isn't in a numbered list. */
  onSetValue?: (() => void) | null;
}

function Tile({
  kind,
  level,
  label,
  pressed,
  onClick,
}: {
  kind: ListKind;
  level: NumLevel | null;
  label: string;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.tile}
      data-kind={kind}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      onClick={onClick}
    >
      {!level ? (
        <span className={styles.none}>None</span>
      ) : kind === 'bullet' ? (
        <Marker level={level} />
      ) : (
        [1, 2, 3].map((n) => (
          <span key={n} className={styles.line}>
            <Marker level={level} n={n} />
            <span className={styles.rule} />
          </span>
        ))
      )}
    </button>
  );
}

/**
 * The Bullets and Numbering dropdowns: the library, the markers the
 * document already uses, and Change List Level.
 */
export function ListLibrary({ kind, current, used, onPick, onLevel, onDefine, onSetValue }: Props) {
  const [view, setView] = useState<'library' | 'levels'>('library');
  const active = currentFirst(current);
  const titles = TITLES[kind];

  if (view === 'levels' && current) {
    return <LevelPicker current={current} onBack={() => setView('library')} onLevel={onLevel} />;
  }

  const tile = (level: NumLevel, label: string) => (
    <Tile
      key={label}
      kind={kind}
      level={level}
      label={label}
      pressed={sameLevel(active, level)}
      onClick={() => onPick(level)}
    />
  );

  return (
    <div className={styles.library}>
      <div className={styles.title}>{titles.library}</div>
      <div className={styles.grid} data-kind={kind}>
        <Tile
          kind={kind}
          level={null}
          label="None"
          pressed={!current}
          onClick={() => onPick(null)}
        />
        {LIBRARIES[kind].map((choice) => tile(choice.level, choice.label))}
      </div>
      {used.length > 0 && (
        <>
          <div className={styles.title}>{titles.document}</div>
          <div className={styles.grid} data-kind={kind}>
            {used.map((level, index) => tile(level, `${titles.document} ${index + 1}`))}
          </div>
        </>
      )}
      <div className={styles.separator} />
      <ChangeLevelRow disabled={!current} onOpen={() => setView('levels')} />
      {onDefine && (
        <button type="button" className={styles.row} onClick={onDefine}>
          {titles.define}
        </button>
      )}
      {onSetValue !== undefined && (
        <button
          type="button"
          className={styles.row}
          disabled={!onSetValue}
          onClick={() => onSetValue?.()}
        >
          Set Numbering Value…
        </button>
      )}
    </div>
  );
}
