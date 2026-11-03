import { AppIcon, type IconProps } from '../AppIcon';

/** A dark window with a title strip, a bright prompt and a block cursor. */
export function TerminalIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Terminal"
      background={['#14181f', '#0a0c11', '#05060a']}
      defs={(id) => (
        <linearGradient id={`${id}-strip`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5a6070" />
          <stop offset="1" stopColor="#343844" />
        </linearGradient>
      )}
    >
      {(id) => (
        <>
          <rect x="0" y="0" width="100" height="28" fill={`url(#${id}-strip)`} />
          <rect x="0" y="28" width="100" height="1" fill="#000" fillOpacity="0.6" />
          <circle cx="21" cy="18" r="3.4" fill="#ff6259" />
          <circle cx="32" cy="18" r="3.4" fill="#ffc53d" />
          <circle cx="43" cy="18" r="3.4" fill="#35d07a" />
          <path
            d="M23 47l15 13-15 13"
            fill="none"
            stroke="#5dffa8"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="46" y="47" width="14" height="27" rx="1.5" fill="#f2fff8" />
        </>
      )}
    </AppIcon>
  );
}
