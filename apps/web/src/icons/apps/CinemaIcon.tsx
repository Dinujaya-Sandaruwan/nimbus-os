import { AppIcon, type IconProps } from '../AppIcon';

const HOLES = [24, 37, 50, 63, 76];

/** A lit cinema screen in a strip of film. */
export function CinemaIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Cinema"
      background={['#191a2e', '#0a0b16']}
      defs={(id) => (
        <linearGradient id={`${id}-screen`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffb347" />
          <stop offset="0.55" stopColor="#ff5e62" />
          <stop offset="1" stopColor="#c2267d" />
        </linearGradient>
      )}
    >
      {(id) => (
        <>
          {HOLES.map((y) => (
            <g key={y} fill="#ffffff" fillOpacity="0.62">
              <rect x="13" y={y - 4} width="7" height="8" rx="1.8" />
              <rect x="80" y={y - 4} width="7" height="8" rx="1.8" />
            </g>
          ))}
          <rect x="25" y="21" width="50" height="58" rx="7" fill={`url(#${id}-screen)`} />
          <path
            d="M42.5 37.8c0-2.3 2.5-3.8 4.5-2.6l17.4 10.4c1.9 1.2 1.9 4 0 5.1L47 61.1c-2 1.2-4.5-.3-4.5-2.6Z"
            fill="#ffffff"
            transform="translate(0 2)"
          />
        </>
      )}
    </AppIcon>
  );
}
