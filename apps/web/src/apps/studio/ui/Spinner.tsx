/** A small spinner that fades in after a moment, so quick work doesn't flash it. */
import styles from './Spinner.module.css';

export function Spinner({ size = 12 }: { size?: number }) {
  return <span className={styles.spinner} style={{ width: size, height: size }} aria-hidden />;
}
