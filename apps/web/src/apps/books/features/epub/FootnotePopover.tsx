/** A footnote's text, shown over the page it was called from. */
import styles from '../../shared/panels.module.css';

export interface Footnote {
  paragraphs: string[];
  x: number;
  y: number;
  spine: number;
  fragment: string;
}

export function FootnotePopover({
  note,
  stageWidth,
  onClose,
  onGo,
}: {
  note: Footnote;
  stageWidth: number;
  onClose: () => void;
  onGo: () => void;
}) {
  const width = Math.min(420, stageWidth - 32);
  const left = Math.max(16, Math.min(stageWidth - width - 16, note.x - width / 2));
  return (
    <div
      className={`${styles.popover} ${styles.footnote}`}
      style={{ left, top: Math.max(60, note.y + 22) }}
      role="dialog"
      aria-label="Footnote"
    >
      <div className={styles.footnoteBody}>
        {note.paragraphs.map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
      <div className={styles.footnoteFooter}>
        <button type="button" className={styles.barButton} onClick={onGo}>
          Go to note
        </button>
        <button type="button" className={styles.barButton} onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
