import { AppIcon, type IconProps } from '../AppIcon';

const SPOKES = [0, 72, 144, 216, 288];

/** A round brass safe door, its handle ready to turn, on deep green. */
export function VaultIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Vault"
      background={['#2e8b6d', '#176a54', '#0c4a3b']}
      defs={(id) => (
        <linearGradient id={`${id}-brass`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe9b0" />
          <stop offset="1" stopColor="#d59a3e" />
        </linearGradient>
      )}
    >
      {(id) => (
        <>
          <circle cx="50" cy="50" r="31" fill={`url(#${id}-brass)`} />
          <circle cx="50" cy="50" r="24.5" fill="#123f35" />
          <circle cx="50" cy="50" r="24.5" fill="none" stroke="#0a2c25" strokeWidth="1" />
          {SPOKES.map((angle) => (
            <rect
              key={angle}
              x="47.6"
              y="29.5"
              width="4.8"
              height="20"
              rx="2.4"
              fill={`url(#${id}-brass)`}
              transform={`rotate(${angle} 50 50)`}
            />
          ))}
          <circle cx="50" cy="50" r="7.5" fill={`url(#${id}-brass)`} />
          <circle cx="50" cy="50" r="2.6" fill="#8a5f1f" />
        </>
      )}
    </AppIcon>
  );
}
