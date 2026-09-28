import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';

import { sameLevel, type ListKind, type SelectionList } from '../../shared/editor/lists';
import { LEVELS } from '../../shared/model/numbering';
import type { NumLevel } from '../../shared/model/types';

import { LIBRARIES, markerText } from './library';
import styles from './ListLibrary.module.css';

const TITLES: Record<ListKind, { library: string; document: string }> = {
  bullet: { library: 'Bullet Library', document: 'Document Bullets' },
  number: { library: 'Numbering Library', document: 'Document Numbering Formats' },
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
}

/** The selection's level as a first level, to find it in the library. */
function activeFirst(current: SelectionList | null): NumLevel | undefined {
  const index = current?.level ?? null;
  const level = index === null ? undefined : current?.levels[index];
  return level && { ...level, text: level.text.replaceAll(`%${(index ?? 0) + 1}`, '%1') };
}

function Marker({ level, n = 1 }: { level: NumLevel; n?: number }) {
  return (
    <span
      className={styles.marker}
      data-align={level.align}
      style={{ fontFamily: level.run?.font ? `"${level.run.font}", Calibri, Carlito` : undefined }}
    >
      {markerText(level, n)}
    </span>
  );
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
export function ListLibrary({ kind, current, used, onPick, onLevel }: Props) {
  const [view, setView] = useState<'library' | 'levels'>('library');
  const active = activeFirst(current);
  const titles = TITLES[kind];

  if (view === 'levels' && current) {
    return (
      <div className={styles.library}>
        <button type="button" className={styles.row} onClick={() => setView('library')}>
          <ChevronLeft size={14} />
          Change List Level
        </button>
        <div className={styles.separator} />
        {Array.from({ length: LEVELS }, (_, index) => {
          const level = current.levels[index];
          return (
            <button
              key={index}
              type="button"
              className={styles.row}
              aria-label={`Level ${index + 1}`}
              aria-pressed={current.level === index}
              onClick={() => onLevel(index)}
            >
              <span className={styles.levelLine} style={{ paddingLeft: index * 10 }}>
                {level && <Marker level={level} />}
                <span className={styles.rule} />
              </span>
            </button>
          );
        })}
      </div>
    );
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
      <button
        type="button"
        className={styles.row}
        disabled={!current}
        onClick={() => setView('levels')}
      >
        <span className={styles.grow}>Change List Level</span>
        <ChevronRight size={14} />
      </button>
    </div>
  );
}
