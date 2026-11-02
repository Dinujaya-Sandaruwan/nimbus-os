import { AppIcon, type IconProps } from '@/icons/AppIcon';

import { FACE } from './poses';

/** Saano's grinning face on a sunny orange plate, with comic burst rays. */
export function SaanoIcon(props: IconProps) {
  return (
    <AppIcon {...props} label="Saano" background={['#ffc94a', '#ff9a2e', '#f2622e']}>
      <g fill="#fff" fillOpacity="0.22">
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M50 50L46 -4H54Z" transform={`rotate(${i * 30} 50 50)`} />
        ))}
      </g>
      <image href={FACE} x="8" y="10" width="84" height="84" />
    </AppIcon>
  );
}
