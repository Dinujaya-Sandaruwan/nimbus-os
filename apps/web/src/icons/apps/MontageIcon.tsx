import { AppIcon, type IconProps } from '../AppIcon';

export function MontageIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Montage"
      background={['#2b1856', '#0d0822']}
      defs={(id) => (
        <linearGradient id={`${id}-screen`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff8a5c" />
          <stop offset="0.55" stopColor="#c24d9e" />
          <stop offset="1" stopColor="#5b3fd1" />
        </linearGradient>
      )}
    >
      {(id) => (
        <>
          <rect x="16" y="15" width="68" height="40" rx="5" fill={`url(#${id}-screen)`} />
          <path
            d="M16 45l18-14 12 10 10-7 28 18v1a5 5 0 0 1-5 5H21a5 5 0 0 1-5-5z"
            fill="#2b1856"
            fillOpacity="0.45"
          />
          <path d="M45 28v14l12-7z" fill="#fff" fillOpacity="0.92" />
          <rect x="16" y="62" width="30" height="8" rx="2" fill="#9b9bff" />
          <rect x="48" y="62" width="22" height="8" rx="2" fill="#a990dd" />
          <rect x="72" y="62" width="12" height="8" rx="2" fill="#e384e3" />
          <rect x="16" y="73" width="42" height="8" rx="2" fill="#8cc36b" />
          <rect x="60" y="73" width="24" height="8" rx="2" fill="#8cc36b" fillOpacity="0.7" />
          <path d="M55 58h8l-4 4z" fill="#ff5a5a" />
          <rect x="58.25" y="60" width="1.5" height="25" fill="#ff5a5a" />
        </>
      )}
    </AppIcon>
  );
}
