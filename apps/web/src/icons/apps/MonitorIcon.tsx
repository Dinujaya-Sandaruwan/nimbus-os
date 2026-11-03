import { AppIcon, type IconProps } from '../AppIcon';

/** A performance gauge, green through amber to red, with its needle up in the green. */
export function MonitorIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="System Monitor"
      background={['#26335c', '#121a36', '#0b1024']}
      defs={(id) => (
        <linearGradient id={`${id}-dial`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2fe39a" />
          <stop offset="0.55" stopColor="#ffd84a" />
          <stop offset="1" stopColor="#ff4f5e" />
        </linearGradient>
      )}
    >
      {(id) => (
        <>
          <path
            d="M21 70a31 31 0 1 1 58 0"
            fill="none"
            stroke={`url(#${id}-dial)`}
            strokeWidth="11"
            strokeLinecap="round"
          />
          <path d="M50 59L38 40" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" />
          <circle cx="50" cy="59" r="7" fill="#fff" />
        </>
      )}
    </AppIcon>
  );
}
