import { AppIcon, type IconProps } from '../AppIcon';

export function EditorIcon(props: IconProps) {
  return (
    <AppIcon {...props} label="Editor" background={['#8b7cff', '#5b3fd9', '#3c2aa8']}>
      <rect x="20" y="22" width="60" height="56" rx="7" fill="#1b1540" opacity="0.55" />
      <path
        d="M40 38l-11 12 11 12M60 38l11 12-11 12"
        fill="none"
        stroke="#fff"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M53.5 33l-7 34" stroke="#b9f5ff" strokeWidth="5.5" strokeLinecap="round" />
    </AppIcon>
  );
}
