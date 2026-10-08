import type { ReactNode } from 'react';

import { PendingButton } from './PendingButton';
import { usePending } from './usePending';

/**
 * A PendingButton that runs its own `onClick`: while the promise it returns
 * is unsettled, further clicks are ignored and, after a moment, a spinner
 * shows over the label.
 */
export function RunButton({
  children,
  primary,
  disabled,
  onClick,
}: {
  children: ReactNode;
  primary?: boolean;
  disabled?: boolean;
  onClick: () => unknown;
}) {
  const { run, pending, spinning } = usePending(onClick);
  return (
    <PendingButton
      primary={primary}
      disabled={disabled}
      pending={pending}
      spinning={spinning}
      onClick={run}
    >
      {children}
    </PendingButton>
  );
}
