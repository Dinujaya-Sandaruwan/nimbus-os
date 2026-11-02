import { AppIcon, type IconProps } from '../AppIcon';

export function SlidesIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Slides"
      background={['#ea6a3f', '#a02c0d']}
      defs={(id) => (
        <>
          <linearGradient id={`${id}-page`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#fbe7df" />
          </linearGradient>
          <linearGradient id={`${id}-pie`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffd98a" />
            <stop offset="1" stopColor="#e89a2c" />
          </linearGradient>
        </>
      )}
    >
      {(id) => (
        <>
          <rect x="14" y="24" width="72" height="46" rx="5" fill={`url(#${id}-page)`} />
          <path d="M19 24h62a5 5 0 0 1 5 5v5H14v-5a5 5 0 0 1 5-5z" fill="#c43e1c" />
          <path d="M48 70v10M36 82h24" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
          <circle cx="36" cy="52" r="12" fill="#f3c8b8" />
          <path d="M36 52V40a12 12 0 0 1 12 12z" fill={`url(#${id}-pie)`} />
          <path
            d="M56 45h22M56 52h22M56 59h14"
            stroke="#c98a76"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </>
      )}
    </AppIcon>
  );
}
