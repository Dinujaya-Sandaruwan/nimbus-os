import { AppIcon, type IconProps } from '../AppIcon';

export function DisplayIcon(props: IconProps) {
  return (
    <AppIcon {...props} label="Display" background={['#4f7cf7', '#2d4fd0', '#1b2f8f']}>
      <rect x="18" y="22" width="64" height="42" rx="5" fill="#0f172a" />
      <rect
        x="18"
        y="22"
        width="64"
        height="42"
        rx="5"
        fill="none"
        stroke="#f4f6fb"
        strokeWidth="4"
      />
      <rect x="26" y="30" width="24" height="16" rx="2" fill="#60a5fa" />
      <rect x="40" y="38" width="30" height="18" rx="2" fill="#e5e7eb" />
      <rect x="40" y="38" width="30" height="4" rx="1" fill="#2563eb" />
      <path d="M40 76h20M50 66v10" stroke="#f4f6fb" strokeWidth="5" strokeLinecap="round" />
    </AppIcon>
  );
}
