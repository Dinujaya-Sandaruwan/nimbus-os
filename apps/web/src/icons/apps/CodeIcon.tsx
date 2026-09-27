import { AppIcon, type IconProps } from '../AppIcon';

export function CodeIcon(props: IconProps) {
  return (
    <AppIcon {...props} label="Code" background={['#4fb3ff', '#1f7ae0', '#1450a8']}>
      {/* A dark editor window with a side bar. */}
      <rect x="18" y="22" width="64" height="56" rx="7" fill="#0d1b33" opacity="0.72" />
      <rect x="18" y="22" width="14" height="56" rx="7" fill="#0a1426" opacity="0.8" />
      <circle cx="25" cy="32" r="2.6" fill="#7cc4ff" />
      <circle cx="25" cy="42" r="2.6" fill="#7cc4ff" opacity="0.6" />
      <circle cx="25" cy="52" r="2.6" fill="#7cc4ff" opacity="0.6" />
      <path
        d="M49 39l-9 11 9 11M65 39l9 11-9 11"
        fill="none"
        stroke="#fff"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M59.5 35l-5 30" stroke="#9fe6ff" strokeWidth="5" strokeLinecap="round" />
    </AppIcon>
  );
}
