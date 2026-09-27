import { AppIcon, type IconProps } from '@/icons/AppIcon';

const ROCK = 'M58 22l14 3 10 11 1 13-7 8 4 11-11 9-14-2-9 5-11-6-3-13 5-9-4-10 9-11 10 1z';
const PEBBLE = 'M20 64l7-2 5 4-1 7-6 3-6-3-1-5z';
const SHIP = 'M27 30l-9 22 9-5 9 5z';

/** A craggy glowing rock, a pebble and a little ship firing at them in deep space. */
export function AsteroidsIcon(props: IconProps) {
  return (
    <AppIcon {...props} label="Space Rocks" background={['#1c2552', '#0b1030', '#04060f']}>
      <circle cx="80" cy="18" r="0.9" fill="#fff" opacity="0.8" />
      <circle cx="14" cy="84" r="0.8" fill="#fff" opacity="0.6" />
      <circle cx="88" cy="86" r="1" fill="#cfe2ff" opacity="0.7" />
      <circle cx="44" cy="12" r="0.7" fill="#fff" opacity="0.6" />
      <circle cx="12" cy="18" r="0.7" fill="#fff" opacity="0.5" />
      <ellipse cx="68" cy="74" rx="26" ry="18" fill="#5a3fbf" opacity="0.18" />
      {[ROCK, PEBBLE].map((d) => (
        <g key={d} fill="none" strokeLinejoin="round">
          <path
            d={d}
            fill="#050818"
            fillOpacity="0.7"
            stroke="#5aa8ff"
            strokeWidth="6"
            strokeOpacity="0.18"
          />
          <path d={d} stroke="#5aa8ff" strokeWidth="3" strokeOpacity="0.35" />
          <path d={d} stroke="#e6f3ff" strokeWidth="1.6" />
        </g>
      ))}
      <g fill="none" strokeLinejoin="round" transform="rotate(38 27 43)">
        <path d={SHIP} stroke="#6ff0ff" strokeWidth="6" strokeOpacity="0.2" />
        <path d={SHIP} stroke="#ffffff" strokeWidth="1.8" />
        <path d="M24 50l3 7 3-7" stroke="#ff9b45" strokeWidth="1.6" />
      </g>
      <circle cx="44" cy="34" r="3.2" fill="#8cecff" opacity="0.35" />
      <circle cx="44" cy="34" r="1.4" fill="#fff" />
      <circle cx="52" cy="26" r="3.2" fill="#8cecff" opacity="0.35" />
      <circle cx="52" cy="26" r="1.4" fill="#fff" />
    </AppIcon>
  );
}
