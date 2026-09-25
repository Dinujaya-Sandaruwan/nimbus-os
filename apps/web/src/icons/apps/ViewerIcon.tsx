import { AppIcon, type IconProps } from '../AppIcon';

export function ViewerIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Viewer"
      background={['#f5f7fb', '#dfe4ee']}
      defs={(id) => (
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7cc4ff" />
          <stop offset="1" stopColor="#c8e7ff" />
        </linearGradient>
      )}
    >
      {(id) => (
        <>
          <rect
            x="22"
            y="26"
            width="56"
            height="42"
            rx="5"
            fill="#fff"
            stroke="#c9d0dc"
            transform="rotate(-8 50 47)"
          />
          <g transform="rotate(4 50 52)">
            <rect x="20" y="30" width="60" height="46" rx="5" fill="#fff" stroke="#b8c1cf" />
            <rect x="24" y="34" width="52" height="38" rx="3" fill={`url(#${id}-sky)`} />
            <circle cx="63" cy="44" r="5" fill="#ffd166" />
            <path d="M24 72V62l12-11 10 9 9-7 21 17v2z" fill="#36b37e" />
            <path d="M24 72l18-15 16 15z" fill="#2a9467" />
          </g>
        </>
      )}
    </AppIcon>
  );
}
