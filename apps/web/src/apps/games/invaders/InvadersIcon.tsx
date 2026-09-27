import { AppIcon, type IconProps } from '@/icons/AppIcon';

import { PLAYER, SPECIES } from './art';
import { PixelArt } from './PixelArt';

const BEETLE = SPECIES[1]?.[0] ?? [];

/** A pixel alien bearing down on a cannon under a starry sky. */
export function InvadersIcon(props: IconProps) {
  return (
    <AppIcon {...props} label="Invaders" background={['#2a1d5c', '#120d33', '#06051a']}>
      <g fill="#fff">
        <circle cx="18" cy="20" r="0.9" opacity="0.8" />
        <circle cx="82" cy="16" r="0.7" opacity="0.6" />
        <circle cx="74" cy="56" r="0.8" opacity="0.7" />
        <circle cx="22" cy="60" r="0.6" opacity="0.5" />
        <circle cx="50" cy="12" r="0.6" opacity="0.6" />
      </g>
      <ellipse cx="50" cy="36" rx="34" ry="22" fill="#c77dff" opacity="0.18" />
      <PixelArt bitmap={BEETLE} color="#d58bff" x={22.5} y={17} size={5} />
      <rect x="48.6" y="60" width="2.8" height="9" rx="1" fill="#e6fbff" />
      <rect x="47.6" y="59" width="4.8" height="11" rx="2.4" fill="#bff6ff" opacity="0.3" />
      <PixelArt bitmap={PLAYER} color="#4cf06f" x={33.1} y={72} size={2.6} />
      <rect x="10" y="93" width="80" height="1.4" fill="#4cf06f" opacity="0.7" />
    </AppIcon>
  );
}
