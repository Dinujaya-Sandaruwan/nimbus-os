import { useId } from 'react';

import type { IconProps } from '../AppIcon';

/** The trash can: a frosted glass bin, drawn without an icon plate. */
export function TrashIcon({ size = 64, className, full = false }: IconProps & { full?: boolean }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      role="img"
      aria-label="Trash"
    >
      <defs>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#e8ecf3" stopOpacity="0.8" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#d5dbe6" stopOpacity="0.8" />
        </linearGradient>
        <filter id={`${id}-shadow`} x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" floodOpacity="0.3" />
        </filter>
      </defs>
      <g filter={`url(#${id}-shadow)`}>
        <path
          d="M24 26h52l-5.5 60a6 6 0 0 1-6 5.4H35.5a6 6 0 0 1-6-5.4z"
          fill={`url(#${id}-glass)`}
          stroke="#9aa3b3"
          strokeWidth="1"
        />
        {full && (
          <g>
            <rect
              x="32"
              y="16"
              width="20"
              height="16"
              rx="2"
              fill="#fff"
              transform="rotate(-14 42 24)"
              stroke="#c9d0dc"
            />
            <rect
              x="46"
              y="14"
              width="22"
              height="18"
              rx="2"
              fill="#f4f7ff"
              transform="rotate(10 57 23)"
              stroke="#c9d0dc"
            />
          </g>
        )}
        {[36, 44, 52, 60, 68].map((x) => (
          <path
            key={x}
            d={`M${x} 34l${(x - 50) * -0.02} 50`}
            stroke="#aab2c0"
            strokeWidth="1.6"
            opacity="0.7"
          />
        ))}
        <rect
          x="20"
          y="22"
          width="60"
          height="7"
          rx="3.5"
          fill="#f8fafc"
          stroke="#9aa3b3"
          strokeWidth="1"
        />
      </g>
    </svg>
  );
}
