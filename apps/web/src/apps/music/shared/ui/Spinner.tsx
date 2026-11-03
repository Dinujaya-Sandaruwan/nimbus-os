import styles from './Spinner.module.css';

/** The waiting ring. Inherits its colour; `size` is in pixels. */
export function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <span
      className={`${styles.spinner} ${className ?? ''}`}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-label="Loading"
    />
  );
}

/** Three bars that dance beside the song that's playing. */
export function PlayingBars({ paused }: { paused: boolean }) {
  return (
    <span
      className={styles.bars}
      data-paused={paused || undefined}
      aria-label={paused ? 'Paused' : 'Playing'}
    >
      <span />
      <span />
      <span />
    </span>
  );
}
