import styles from './Poster.module.css';

/** A video's poster: it fills the tile, or a list row's icon when `small`. */
export function Poster({ src, small }: { src: string; small?: boolean }) {
  return (
    <span className={styles.poster} data-poster data-small={small || undefined}>
      {!small && <img className={styles.backdrop} src={src} alt="" draggable={false} />}
      <img className={styles.picture} src={src} alt="" draggable={false} />
    </span>
  );
}
