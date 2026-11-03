import type { ReactNode } from 'react';

import type { IconProps } from './AppIcon';
import { Monogram, type MonogramLetters } from './Monogram';
import { ObjectIcon } from './ObjectIcon';

export interface OfficePalette {
  /** The tile holding the initial, top to bottom. */
  tile: [string, string];
  /** The front sheet, top to bottom. */
  sheet: [string, string];
  /** The sheet layered behind it, top to bottom. */
  back: [string, string];
  /** The turned-over corner. */
  fold: string;
}

interface OfficeIconProps extends IconProps {
  label: string;
  letter: MonogramLetters;
  palette: OfficePalette;
  /** The layered, folded sheets and what's on them, drawn behind the tile. */
  children: (id: string) => ReactNode;
}

/**
 * The office suite's family: a saturated tile with a bold white initial,
 * overlapping layered sheets that show what the app makes.
 */
export function OfficeIcon({ label, letter, palette, children, ...props }: OfficeIconProps) {
  return (
    <ObjectIcon
      {...props}
      label={label}
      defs={(id) => (
        <>
          <Ramp id={`${id}-tile`} stops={palette.tile} diagonal />
          <Ramp id={`${id}-sheet`} stops={palette.sheet} />
          <Ramp id={`${id}-back`} stops={palette.back} />
          <filter id={`${id}-lift`} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow
              dx="1.2"
              dy="1.6"
              stdDeviation="2"
              floodColor="#000"
              floodOpacity="0.32"
            />
          </filter>
        </>
      )}
    >
      {(id) => (
        <>
          {children(id)}
          <rect
            x="6"
            y="34"
            width="52"
            height="52"
            rx="8"
            fill={`url(#${id}-tile)`}
            filter={`url(#${id}-lift)`}
          />
          <rect
            x="6.5"
            y="34.5"
            width="51"
            height="51"
            rx="7.5"
            fill="none"
            stroke="#fff"
            strokeOpacity="0.22"
          />
          <Monogram
            letters={letter}
            cx={32}
            cy={60}
            capHeight={letter === 'W' ? 27 : 33}
            fill="#fff"
          />
        </>
      )}
    </ObjectIcon>
  );
}

function Ramp({
  id,
  stops,
  diagonal = false,
}: {
  id: string;
  stops: [string, string];
  diagonal?: boolean;
}) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2={diagonal ? '1' : '0'} y2="1">
      <stop offset="0" stopColor={stops[0]} />
      <stop offset="1" stopColor={stops[1]} />
    </linearGradient>
  );
}
