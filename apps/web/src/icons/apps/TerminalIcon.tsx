import { AppIcon, type IconProps } from '../AppIcon';

/** A black screen set in a brushed silver bezel, with a plain white prompt on it. */
export function TerminalIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Terminal"
      background={['#f6f7f9', '#d3d7dd', '#9fa6b0']}
      defs={(id) => (
        <>
          <linearGradient id={`${id}-screen`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2b303b" />
            <stop offset="0.5" stopColor="#14171d" />
            <stop offset="1" stopColor="#090a0e" />
          </linearGradient>
          <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.14" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </>
      )}
    >
      {(id) => (
        <>
          <rect x="12" y="13" width="76" height="74" rx="9" fill="#5d636e" />
          <rect x="13.5" y="14.5" width="73" height="71" rx="7.5" fill={`url(#${id}-screen)`} />
          <path
            d="M13.5 22a7.5 7.5 0 0 1 7.5-7.5h58a7.5 7.5 0 0 1 7.5 7.5v18c-22 7-51 7-73 0z"
            fill={`url(#${id}-glass)`}
          />
          <path
            d="M27 38l17 13-17 13"
            fill="none"
            stroke="#fff"
            strokeWidth="8.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="49" y="60" width="24" height="8.5" rx="2.5" fill="#fff" />
        </>
      )}
    </AppIcon>
  );
}
