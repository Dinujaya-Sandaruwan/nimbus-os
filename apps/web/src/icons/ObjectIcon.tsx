import { useId, type ReactNode } from 'react';

import type { IconProps } from './AppIcon';

interface ObjectIconProps extends IconProps {
  label: string;
  /** The object, filling the same 6-94 box as an app icon plate. */
  children: (id: string) => ReactNode;
  /** Gradients referenced by the object. */
  defs?: (id: string) => ReactNode;
}

/**
 * Frame for an icon that is an object rather than a plate, like the Trash:
 * same box and same drop shadow as AppIcon, nothing behind the drawing.
 */
export function ObjectIcon({ size = 64, className, label, children, defs }: ObjectIconProps) {
  const id = useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      role="img"
      aria-label={label}
    >
      <defs>
        <filter id={`${id}-shadow`} x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="2.2" stdDeviation="2.2" floodColor="#000" floodOpacity="0.28" />
        </filter>
        {defs?.(id)}
      </defs>
      <g filter={`url(#${id}-shadow)`}>{children(id)}</g>
    </svg>
  );
}
