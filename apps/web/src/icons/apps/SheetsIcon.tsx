import { AppIcon, type IconProps } from '../AppIcon';

export function SheetsIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Sheets"
      background={['#33a165', '#0e4f2c']}
      defs={(id) => (
        <>
          <linearGradient id={`${id}-sheet`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#e2f2e8" />
          </linearGradient>
          <linearGradient id={`${id}-bar`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffd98a" />
            <stop offset="1" stopColor="#e89a2c" />
          </linearGradient>
        </>
      )}
    >
      {(id) => (
        <>
          <rect x="18" y="18" width="58" height="62" rx="5" fill={`url(#${id}-sheet)`} />
          <path d="M23 18h48a5 5 0 0 1 5 5v7H18v-7a5 5 0 0 1 5-5z" fill="#217346" />
          <rect x="18" y="30" width="12" height="50" fill="#cfe6d8" />
          <g stroke="#9fc9b0" strokeWidth="1.5">
            <path d="M18 42.5h58M18 55h58M18 67.5h58" />
            <path d="M30 18v62M45 30v50M60 30v50" />
          </g>
          <rect x="54" y="52" width="32" height="32" rx="6" fill="#123d25" />
          <rect x="60" y="70" width="5" height="9" rx="1" fill={`url(#${id}-bar)`} />
          <rect x="67.5" y="64" width="5" height="15" rx="1" fill={`url(#${id}-bar)`} />
          <rect x="75" y="58" width="5" height="21" rx="1" fill={`url(#${id}-bar)`} />
        </>
      )}
    </AppIcon>
  );
}
