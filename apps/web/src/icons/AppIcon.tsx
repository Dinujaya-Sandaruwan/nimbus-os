import { useId, type ReactNode } from 'react';

import { SQUIRCLE } from './squircle';

export interface IconProps {
  size?: number;
  className?: string;
}

interface AppIconProps extends IconProps {
  /** Two or three colour stops for the plate, top to bottom. */
  background: string[];
  /** Glyph drawn on top of the plate in the 100 × 100 coordinate space. */
  children: ReactNode | ((id: string) => ReactNode);
  /** Extra <defs> (gradients, filters) referenced by the glyph. */
  defs?: (id: string) => ReactNode;
  label: string;
  /** The soft highlight across the top of the plate. Flat designs turn it off. */
  gloss?: boolean;
}

/**
 * Shared frame for every app icon: a superellipse plate with a vertical
 * gradient, a soft top highlight, an inner edge and a drop shadow.
 */
export function AppIcon({
  size = 64,
  className,
  background,
  children,
  defs,
  label,
  gloss = true,
}: AppIconProps) {
  const id = useId().replace(/:/g, '');
  const stops = background.length === 1 ? [background[0], background[0]] : background;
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
        <linearGradient id={`${id}-plate`} x1="0" y1="0" x2="0" y2="1">
          {stops.map((color, index) => (
            <stop key={index} offset={index / (stops.length - 1)} stopColor={color} />
          ))}
        </linearGradient>
        <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0.04" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <filter id={`${id}-shadow`} x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="2.2" stdDeviation="2.2" floodColor="#000" floodOpacity="0.28" />
        </filter>
        <clipPath id={`${id}-clip`}>
          <path d={SQUIRCLE} />
        </clipPath>
        {defs?.(id)}
      </defs>
      <g filter={`url(#${id}-shadow)`}>
        <path d={SQUIRCLE} fill={`url(#${id}-plate)`} />
      </g>
      <g clipPath={`url(#${id}-clip)`}>
        {typeof children === 'function' ? children(id) : children}
        {gloss && <path d={SQUIRCLE} fill={`url(#${id}-shine)`} />}
      </g>
      <path d={SQUIRCLE} fill="none" stroke="#000" strokeOpacity="0.14" strokeWidth="0.6" />
    </svg>
  );
}
