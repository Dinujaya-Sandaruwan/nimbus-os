import { AppIcon, type IconProps } from '@/icons/AppIcon';

const ROWS: [string, string][] = [
  ['#ff8a9b', '#e23a55'],
  ['#ffc38a', '#ef7a26'],
  ['#fff09a', '#e6b61e'],
  ['#9af0f0', '#26adb8'],
];

/** A wall of glossy bricks with a gap knocked in it, a glowing ball and a paddle. */
export function BrickBreakerIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Brick Breaker"
      background={['#2a2f7a', '#161a4a', '#07091f']}
      defs={(id) => (
        <radialGradient id={`${id}-ball`} cx="0.35" cy="0.3" r="0.75">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.5" stopColor="#cfe6ff" />
          <stop offset="1" stopColor="#5c7596" />
        </radialGradient>
      )}
    >
      {(id) => (
        <>
          <circle cx="22" cy="80" r="0.9" fill="#fff" opacity="0.7" />
          <circle cx="82" cy="60" r="0.7" fill="#fff" opacity="0.6" />
          <circle cx="12" cy="56" r="0.6" fill="#fff" opacity="0.5" />
          {ROWS.map(([light, base], row) =>
            [0, 1, 2, 3].map((col) => {
              // A couple of bricks already knocked out.
              if ((row === 3 && col === 1) || (row === 2 && col === 2)) return null;
              const x = 12 + col * 19.5;
              const y = 16 + row * 9.5;
              return (
                <g key={`${row}-${col}`}>
                  <rect x={x} y={y} width="18" height="8" rx="1.6" fill={base} />
                  <rect
                    x={x + 1}
                    y={y + 1}
                    width="16"
                    height="3"
                    rx="1"
                    fill={light}
                    opacity="0.8"
                  />
                  <rect
                    x={x}
                    y={y}
                    width="18"
                    height="8"
                    rx="1.6"
                    fill="none"
                    stroke="#000"
                    strokeOpacity="0.35"
                    strokeWidth="0.8"
                  />
                </g>
              );
            }),
          )}
          <path
            d="M46 66 L40 74"
            stroke="#6fc8ff"
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.35"
          />
          <circle cx="48" cy="63" r="9" fill="#6fc8ff" opacity="0.25" />
          <circle cx="48" cy="63" r="5" fill={`url(#${id}-ball)`} />
          <rect x="28" y="76" width="40" height="7" rx="3.5" fill="#c9d3de" />
          <rect x="28" y="76" width="7" height="7" rx="3.5" fill="#27a8ff" />
          <rect x="61" y="76" width="7" height="7" rx="3.5" fill="#27a8ff" />
          <rect x="35" y="77" width="26" height="1.4" fill="#fff" opacity="0.85" />
        </>
      )}
    </AppIcon>
  );
}
