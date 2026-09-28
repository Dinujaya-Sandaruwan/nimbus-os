import { AppIcon, type IconProps } from '../AppIcon';

/** Broadcast arcs either side of the microphone: [radius, opacity]. */
const ARCS = [
  [17, 0.95],
  [25, 0.6],
] as const;

/** A microphone sending out broadcast arcs on a violet gradient. */
export function PodcastsIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Podcasts"
      background={['#8f5bff', '#6a2fe0', '#3d1a9e']}
      defs={(id) => (
        <linearGradient id={`${id}-mic`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e3d8ff" />
        </linearGradient>
      )}
    >
      {(id) => (
        <>
          {ARCS.map(([r, opacity]) => (
            <g
              key={r}
              fill="none"
              stroke="#fff"
              strokeOpacity={opacity}
              strokeWidth="4"
              strokeLinecap="round"
            >
              <path d={`M${50 - r * 0.7} ${44 + r * 0.7}a${r} ${r} 0 0 1 0 ${-r * 1.4}`} />
              <path d={`M${50 + r * 0.7} ${44 - r * 0.7}a${r} ${r} 0 0 1 0 ${r * 1.4}`} />
            </g>
          ))}
          <rect x="42" y="26" width="16" height="28" rx="8" fill={`url(#${id}-mic)`} />
          <path
            d="M50 60v12M42 74h16"
            stroke="#fff"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="50" cy="44" r="3" fill="#6a2fe0" fillOpacity="0.35" />
        </>
      )}
    </AppIcon>
  );
}
