import { AppIcon, type IconProps } from '@/icons/AppIcon';

const TILES: [x: number, y: number, open: boolean, text?: string, color?: string][] = [
  [16, 16, true, '1', '#1e4fd8'],
  [40, 16, true, '2', '#1f7a1f'],
  [64, 16, false],
  [16, 40, true],
  [40, 40, true, '3', '#d32020'],
  [64, 40, false],
  [16, 64, true, '1', '#1e4fd8'],
  [40, 64, false],
  [64, 64, false],
];

/** A corner of a minefield: opened numbers, a flag and a glossy mine. */
export function MinesweeperIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Minesweeper"
      background={['#8ea0b8', '#5f7190', '#39465c']}
      defs={(id) => (
        <>
          <linearGradient id={`${id}-tile`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#eef3f9" />
            <stop offset="1" stopColor="#a6b5c9" />
          </linearGradient>
          <radialGradient id={`${id}-mine`} cx="0.35" cy="0.3" r="0.8">
            <stop offset="0" stopColor="#7a818c" />
            <stop offset="0.4" stopColor="#2a2e36" />
            <stop offset="1" stopColor="#050607" />
          </radialGradient>
        </>
      )}
    >
      {(id) => (
        <>
          <rect x="13" y="13" width="74" height="74" rx="6" fill="#26303e" />
          {TILES.map(([x, y, open, text, color]) => (
            <g key={`${x}-${y}`}>
              <rect
                x={x - 0.5}
                y={y - 0.5}
                width="21"
                height="21"
                rx={open ? 1 : 3.5}
                fill={open ? '#e6ebf1' : `url(#${id}-tile)`}
                stroke={open ? '#b9c3cf' : '#5d6c82'}
                strokeWidth="0.8"
              />
              {text && (
                <text
                  x={x + 10}
                  y={y + 16.5}
                  textAnchor="middle"
                  fontSize="15"
                  fontWeight="900"
                  fontFamily="system-ui, sans-serif"
                  fill={color}
                >
                  {text}
                </text>
              )}
            </g>
          ))}
          <path d="M75 20.5v14" stroke="#e8ecf1" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M75 20.5l-8 3.8 8 3.8z" fill="#e5271b" />
          <rect x="70.5" y="34" width="9" height="2.6" rx="1" fill="#2b3038" />
          <g stroke="#15171b" strokeWidth="3" strokeLinecap="round">
            <path d="M64 58v28M50 72h28M54 62l20 20M74 62L54 82" />
          </g>
          <circle cx="64" cy="72" r="10" fill={`url(#${id}-mine)`} />
          <ellipse
            cx="60.5"
            cy="68"
            rx="3"
            ry="2"
            fill="#fff"
            opacity="0.85"
            transform="rotate(-35 60.5 68)"
          />
        </>
      )}
    </AppIcon>
  );
}
