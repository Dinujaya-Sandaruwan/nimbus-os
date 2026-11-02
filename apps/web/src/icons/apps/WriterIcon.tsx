import { AppIcon, type IconProps } from '../AppIcon';

export function WriterIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Writer"
      background={['#3d7be0', '#173f8a']}
      defs={(id) => (
        <>
          <linearGradient id={`${id}-sheet`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#e3ebf8" />
          </linearGradient>
          <linearGradient id={`${id}-nib`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffd98a" />
            <stop offset="1" stopColor="#e89a2c" />
          </linearGradient>
        </>
      )}
    >
      {(id) => (
        <>
          <path
            d="M26 16h34l16 16v50a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4V20a4 4 0 0 1 4-4z"
            fill={`url(#${id}-sheet)`}
          />
          <path d="M60 16v12a4 4 0 0 0 4 4h12z" fill="#b9c9e6" />
          <rect x="30" y="30" width="24" height="5" rx="2.5" fill="#2b579a" />
          <rect x="30" y="42" width="38" height="3" rx="1.5" fill="#8fa6cc" />
          <rect x="30" y="50" width="38" height="3" rx="1.5" fill="#8fa6cc" />
          <rect x="30" y="58" width="30" height="3" rx="1.5" fill="#8fa6cc" />
          <rect x="30" y="66" width="20" height="3" rx="1.5" fill="#8fa6cc" />
          <g transform="rotate(45 70 70)">
            <rect x="65" y="44" width="10" height="26" rx="2" fill="#20355c" />
            <path d="M65 70h10l-5 14z" fill={`url(#${id}-nib)`} />
            <circle cx="70" cy="76" r="1.4" fill="#20355c" />
          </g>
        </>
      )}
    </AppIcon>
  );
}
