import { AppIcon, type IconProps } from '../AppIcon';

/** Four operator tiles on a teal gradient. */
export function CalculatorIcon(props: IconProps) {
  return (
    <AppIcon {...props} label="Calculator" background={['#5eead4', '#14b8a6', '#0f766e']}>
      <rect x="22" y="22" width="26" height="26" rx="7" fill="#fff" />
      <rect x="52" y="22" width="26" height="26" rx="7" fill="#fff" opacity="0.88" />
      <rect x="22" y="52" width="26" height="26" rx="7" fill="#fff" opacity="0.88" />
      <rect x="52" y="52" width="26" height="26" rx="7" fill="#fbbf24" />
      <g stroke="#0f766e" strokeWidth="4" strokeLinecap="round">
        <path d="M35 29v12M29 35h12" />
        <path d="M59 35h12" />
        <path d="M30.5 60.5l9 9M39.5 60.5l-9 9" />
      </g>
      <g stroke="#fff" strokeWidth="4" strokeLinecap="round">
        <path d="M59 62h12M59 68h12" />
      </g>
    </AppIcon>
  );
}
