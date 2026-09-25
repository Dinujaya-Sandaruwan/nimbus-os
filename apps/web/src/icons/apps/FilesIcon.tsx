import { AppIcon, type IconProps } from '../AppIcon';

export function FilesIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Files"
      background={['#63d0ff', '#2f7bf0', '#2657d6']}
      defs={(id) => (
        <>
          <linearGradient id={`${id}-front`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#dce8ff" />
          </linearGradient>
          <linearGradient id={`${id}-back`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#bfe3ff" />
            <stop offset="1" stopColor="#8fc4ff" />
          </linearGradient>
        </>
      )}
    >
      {(id) => (
        <>
          <path
            d="M20 33a5 5 0 0 1 5-5h15.5a5 5 0 0 1 3.9 1.9l3.2 4.1H75a5 5 0 0 1 5 5v33a5 5 0 0 1-5 5H25a5 5 0 0 1-5-5z"
            fill={`url(#${id}-back)`}
          />
          <rect
            x="27"
            y="31"
            width="44"
            height="30"
            rx="3"
            fill="#fff"
            opacity="0.95"
            transform="rotate(-5 49 46)"
          />
          <rect
            x="31"
            y="37"
            width="24"
            height="3"
            rx="1.5"
            fill="#9cc3ff"
            transform="rotate(-5 49 46)"
          />
          <rect
            x="31"
            y="43"
            width="32"
            height="3"
            rx="1.5"
            fill="#c7dcff"
            transform="rotate(-5 49 46)"
          />
          <path
            d="M18 45.5a5 5 0 0 1 5-5h54a5 5 0 0 1 5 5.5l-2.6 25.5a5 5 0 0 1-5 4.5H25.6a5 5 0 0 1-5-4.5z"
            fill={`url(#${id}-front)`}
          />
          <rect x="40" y="55" width="20" height="3.4" rx="1.7" fill="#2f7bf0" opacity="0.55" />
        </>
      )}
    </AppIcon>
  );
}
