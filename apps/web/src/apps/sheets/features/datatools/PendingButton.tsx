import { Loader2 } from 'lucide-react';

import { DialogButton } from '@/components/office/Dialog';

import styles from './DataTools.module.css';

/**
 * A dialog's OK or Finish while its work runs: disabled against repeat
 * clicks, with a spinner over its left edge once the work is slow, so
 * the button keeps its size.
 */
export function PendingButton({
  label,
  pending,
  spinning,
  disabled,
  onClick,
}: {
  label: string;
  pending: boolean;
  spinning: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <DialogButton primary disabled={disabled || pending} onClick={onClick}>
      <span className={styles.pending} aria-busy={pending || undefined}>
        {spinning && <Loader2 className={styles.spinner} size={12} aria-label="Working" />}
        {label}
      </span>
    </DialogButton>
  );
}
