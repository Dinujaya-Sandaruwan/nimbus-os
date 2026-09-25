import { AppIcon, type IconProps } from '../AppIcon';

export function TerminalIcon(props: IconProps) {
  return (
    <AppIcon {...props} label="Terminal" background={['#40434f', '#1d1f27', '#121318']}>
      <rect x="14" y="14" width="72" height="9" fill="#fff" opacity="0.06" />
      <circle cx="21" cy="18.5" r="1.8" fill="#ff6b7f" opacity="0.85" />
      <circle cx="27" cy="18.5" r="1.8" fill="#f5d67b" opacity="0.85" />
      <circle cx="33" cy="18.5" r="1.8" fill="#7ee2a8" opacity="0.85" />
      <path
        d="M27 40l13 11-13 11"
        fill="none"
        stroke="#f4f6fb"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M46 64h24" stroke="#7ee2a8" strokeWidth="6.5" strokeLinecap="round" />
    </AppIcon>
  );
}
