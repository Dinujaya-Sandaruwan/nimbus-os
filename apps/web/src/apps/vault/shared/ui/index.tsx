/** The controls the Vault's panels share, all of which show when they're busy. */
import type { ButtonHTMLAttributes, ReactNode } from 'react';

import styles from './ui.module.css';
import { usePending } from './usePending';

export function Spinner({ size = 14 }: { size?: number }) {
  return (
    <span
      className={styles.spinner}
      style={{ width: size, height: size }}
      role="status"
      aria-label="Loading"
    />
  );
}

/** A thin moving bar along the top of a positioned parent. */
export function ProgressBar() {
  return <div className={styles.progress} role="progressbar" aria-label="Loading" />;
}

const SKELETON_WIDTHS = ['42%', '92%', '86%', '64%', '0', '90%', '78%', '83%', '38%'];

/** Stand-in lines for a note on its way, so loading isn't mistaken for empty. */
export function Skeleton() {
  return (
    <div className={styles.skeleton} aria-hidden="true">
      {SKELETON_WIDTHS.map((width, index) => (
        <span key={index} style={{ width }} />
      ))}
    </div>
  );
}

interface PendingProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  /** May return a promise; further clicks do nothing until it settles. */
  onClick?: () => unknown;
  /** Busy for a reason other than this button's own click. */
  busy?: boolean;
}

/** A labelled button with an optional icon, showing a spinner while its work runs. */
export function PendingButton({
  onClick,
  busy = false,
  primary = false,
  icon,
  children,
  className,
  ...rest
}: PendingProps & { primary?: boolean; icon?: ReactNode }) {
  const { pending, run } = usePending();
  const working = pending || busy;
  return (
    <button
      type="button"
      {...rest}
      className={[styles.button, primary && styles.primary, className].filter(Boolean).join(' ')}
      aria-busy={working}
      onClick={() => {
        if (!busy && onClick) run(onClick);
      }}
    >
      {(icon ?? working) && (
        <span className={`${styles.slot} ${working ? styles.pending : ''}`}>
          {icon}
          {working && <Spinner size={13} />}
        </span>
      )}
      {children}
    </button>
  );
}

/** A square icon button; the same idea without a label. */
export function IconButton({
  onClick,
  busy = false,
  children,
  className,
  ...rest
}: PendingProps & { 'aria-label': string }) {
  const { pending, run } = usePending();
  const working = pending || busy;
  return (
    <button
      type="button"
      title={rest['aria-label']}
      {...rest}
      className={[styles.iconButton, className].filter(Boolean).join(' ')}
      aria-busy={working}
      onClick={() => {
        if (!busy && onClick) run(onClick);
      }}
    >
      <span className={`${styles.slot} ${working ? styles.pending : ''}`}>
        {children}
        {working && <Spinner size={13} />}
      </span>
    </button>
  );
}
