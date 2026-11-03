import { Lock, LockOpen } from 'lucide-react';

import styles from './Locks.module.css';

export type LockState = 'locked' | 'unlocked';

/** The mark on a password-protected folder. */
export function LockBadge({ state, inline }: { state: LockState; inline?: boolean }) {
  const label = state === 'locked' ? 'Password protected' : 'Password protected, unlocked for now';
  const Icon = state === 'locked' ? Lock : LockOpen;
  return (
    <span
      className={styles.badge}
      data-state={state}
      data-inline={inline || undefined}
      role="img"
      aria-label={label}
      title={label}
    >
      <Icon size={inline ? 10 : 12} strokeWidth={2.5} aria-hidden />
    </span>
  );
}
