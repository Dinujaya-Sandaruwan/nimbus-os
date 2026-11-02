import { useAutoSavePrefs } from './autoSave';
import styles from './AutoSaveSwitch.module.css';

/** The title bar's AutoSave switch. */
export function AutoSaveSwitch() {
  const on = useAutoSavePrefs((prefs) => prefs.on);
  const set = useAutoSavePrefs((prefs) => prefs.set);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={styles.switch}
      title="AutoSave: save a document that already has a file a few seconds after each change."
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => set(!on)}
    >
      <span className={styles.label}>AutoSave</span>
      <span className={styles.track} data-on={on}>
        <span className={styles.thumb} />
      </span>
    </button>
  );
}
