import { AppIcon, type IconProps } from '../AppIcon';

/** Sound-wave bars on the record label: [x offset, half height]. */
const BARS = [
  [-6, 3],
  [-3, 6],
  [0, 8],
  [3, 5],
  [6, 3],
] as const;

/** A vinyl record with a sound-wave label on a sunset gradient. */
export function MusicIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Music"
      background={['#ffb35c', '#ff5f6d', '#b83ee0']}
      defs={(id) => (
        <radialGradient id={`${id}-disc`}>
          <stop offset="0" stopColor="#3a3a46" />
          <stop offset="1" stopColor="#15151c" />
        </radialGradient>
      )}
    >
      {(id) => (
        <>
          <circle cx="50" cy="50" r="31" fill={`url(#${id}-disc)`} />
          {[27, 23, 19].map((r) => (
            <circle
              key={r}
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke="#fff"
              strokeOpacity="0.09"
              strokeWidth="1.2"
            />
          ))}
          <path
            d="M31 36a24 24 0 0 1 20-10"
            stroke="#fff"
            strokeOpacity="0.28"
            strokeWidth="2.4"
            fill="none"
            strokeLinecap="round"
          />
          <circle cx="50" cy="50" r="12.5" fill="#ffe8c7" />
          {BARS.map(([x, half]) => (
            <rect
              key={x}
              x={49 + x}
              y={50 - half}
              width="2"
              height={half * 2}
              rx="1"
              fill="#d6456b"
            />
          ))}
        </>
      )}
    </AppIcon>
  );
}
