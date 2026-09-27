import { AppIcon, type IconProps } from '../AppIcon';

export function StudioIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Studio"
      background={['#1d2b4f', '#0c1428']}
      defs={(id) => (
        <>
          <linearGradient id={`${id}-sheet`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#5ec8ff" />
            <stop offset="1" stopColor="#2f6fed" />
          </linearGradient>
          <linearGradient id={`${id}-tip`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffd166" />
            <stop offset="1" stopColor="#ff7a45" />
          </linearGradient>
        </>
      )}
    >
      {(id) => (
        <>
          <rect x="30" y="22" width="44" height="44" rx="6" fill="#2a3c66" stroke="#4d6397" />
          <rect x="24" y="30" width="44" height="44" rx="6" fill="#23345a" stroke="#4d6397" />
          <rect x="18" y="38" width="44" height="44" rx="6" fill={`url(#${id}-sheet)`} />
          <path d="M22 76l12-14 8 8 6-6 10 12z" fill="#fff" fillOpacity="0.55" />
          <circle cx="50" cy="50" r="4" fill="#fff" fillOpacity="0.8" />
          <g transform="rotate(40 68 44)">
            <rect x="64" y="10" width="8" height="34" rx="3" fill="#e9edf5" />
            <rect x="63" y="42" width="10" height="6" rx="1.5" fill="#9aa6bd" />
            <path d="M63 48h10l-2 10q-3 6-6 0z" fill={`url(#${id}-tip)`} />
          </g>
        </>
      )}
    </AppIcon>
  );
}
