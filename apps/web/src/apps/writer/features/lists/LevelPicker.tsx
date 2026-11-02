import { ChevronLeft, ChevronRight } from 'lucide-react';

import type { SelectionList } from '../../shared/editor/lists';
import { LEVELS } from '../../shared/model/numbering';
import type { NumLevel } from '../../shared/model/types';

import { markerText } from './library';
import styles from './ListLibrary.module.css';

/** A level's marker as the list dropdowns draw it. */
export function Marker({ level, n = 1 }: { level: NumLevel; n?: number }) {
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

/** The row at the foot of a list dropdown that opens Change List Level. */
export function ChangeLevelRow({ disabled, onOpen }: { disabled: boolean; onOpen: () => void }) {
  return (
    <button type="button" className={styles.row} disabled={disabled} onClick={onOpen}>
      <span className={styles.grow}>Change List Level</span>
      <ChevronRight size={14} />
    </button>
  );
}

/**
 * Change List Level: the list's nine levels, to move the selection to one.
 * Shown in place of the library, since a nested popover would close it.
 */
export function LevelPicker({
  current,
  onBack,
  onLevel,
}: {
  current: SelectionList;
  onBack: () => void;
  onLevel: (level: number) => void;
}) {
  return (
    <div className={styles.library}>
      <button type="button" className={styles.row} onClick={onBack}>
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
