import type { ReactNode } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';

/** What a command not built yet says in its ScreenTip. */
export const SOON = 'Coming to Sheets soon.';

/**
 * A command Excel has where Excel puts it, greyed out until the feature
 * behind it is built, so the ribbon reads as Excel's from the start.
 */
export function Stub({
  label,
  icon,
  size = 'small',
  showLabel,
  tip,
}: {
  label: string;
  icon?: ReactNode;
  size?: 'large' | 'small';
  showLabel?: boolean;
  tip?: string;
}) {
  return (
    <RibbonButton
      label={label}
      icon={icon}
      size={size}
      showLabel={showLabel ?? (size === 'large' || !icon)}
      disabled
      tip={tip ? `${tip} ${SOON}` : SOON}
    />
  );
}
