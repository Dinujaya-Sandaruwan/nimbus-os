import { AppIcon, type IconProps } from '../AppIcon';

export function AppCenterIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="App Center"
      background={['#38e1c6', '#1c9fd8', '#1a6fd0']}
      defs={(id) => (
        <linearGradient id={`${id}-bag`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#dff4ff" />
        </linearGradient>
      )}
    >
      {(id) => (
        <>
          <path
            d="M38 38v-4a12 12 0 0 1 24 0v4"
            fill="none"
            stroke="#fff"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M27 38h46a3 3 0 0 1 3 3.2l-2.4 32A5 5 0 0 1 68.6 78H31.4a5 5 0 0 1-5-4.8l-2.4-32A3 3 0 0 1 27 38z"
            fill={`url(#${id}-bag)`}
          />
          <path
            d="M50 47c.9 5.3 3.7 8.1 9 9-5.3.9-8.1 3.7-9 9-.9-5.3-3.7-8.1-9-9 5.3-.9 8.1-3.7 9-9z"
            fill="#1c9fd8"
          />
        </>
      )}
    </AppIcon>
  );
}
