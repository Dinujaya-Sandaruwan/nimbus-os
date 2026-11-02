import styles from './Clipboard.module.css';
import type { PasteChoice } from './choices';

/**
 * The gallery of ways to paste, in groups of icons as Excel's Paste menu
 * and Paste Options show them, with Paste Special below when it's offered.
 */
export function PasteGallery({
  choices,
  current,
  onPick,
  onSpecial,
}: {
  choices: readonly PasteChoice[];
  /** The choice already made, as Paste Options marks it. */
  current?: string;
  onPick: (choice: PasteChoice) => void;
  /** Opens Paste Special; left out when it doesn't apply. */
  onSpecial?: () => void;
}) {
  const groups = [...new Set(choices.map((choice) => choice.group))];
  return (
    <div className={styles.gallery} role="menu" aria-label="Paste Options">
      {groups.map((group) => (
        <div key={group} className={styles.galleryGroup}>
          <div className={styles.galleryTitle}>{group}:</div>
          <div className={styles.galleryRow}>
            {choices
              .filter((choice) => choice.group === group)
              .map((choice) => {
                const Icon = choice.icon;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    role="menuitem"
                    className={styles.galleryItem}
                    aria-label={choice.label}
                    aria-current={choice.id === current || undefined}
                    title={choice.label}
                    onClick={() => onPick(choice)}
                  >
                    <Icon size={18} />
                  </button>
                );
              })}
          </div>
        </div>
      ))}
      {onSpecial && (
        <button type="button" role="menuitem" className={styles.galleryLink} onClick={onSpecial}>
          Paste Special...
        </button>
      )}
    </div>
  );
}
