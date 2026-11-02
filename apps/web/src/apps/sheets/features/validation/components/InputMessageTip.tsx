import styles from './Validation.module.css';

/**
 * The yellow note Excel shows beside a selected cell whose rule has an
 * input message: its title in bold over the message. `left` and `top` are
 * in the grid's coordinates, just below and right of the cell.
 */
export function InputMessageTip({
  title,
  message,
  left,
  top,
}: {
  title: string;
  message: string;
  left: number;
  top: number;
}) {
  return (
    <div className={styles.tip} role="tooltip" style={{ left, top }}>
      {title && <div className={styles.tipTitle}>{title}</div>}
      {message && <div>{message}</div>}
    </div>
  );
}
