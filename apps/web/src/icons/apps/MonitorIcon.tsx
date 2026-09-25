import { AppIcon, type IconProps } from '../AppIcon';

export function MonitorIcon(props: IconProps) {
  return (
    <AppIcon {...props} label="System Monitor" background={['#2d3140', '#12141b']}>
      {[34, 50, 66].map((y) => (
        <path key={y} d={`M18 ${y}h64`} stroke="#fff" strokeOpacity="0.08" strokeWidth="1.4" />
      ))}
      <path d="M18 70V58l9-4 8 6 9-20 9 12 8-16 9 10 12-6v30z" fill="#3ddc97" opacity="0.22" />
      <path
        d="M18 58l9-4 8 6 9-20 9 12 8-16 9 10 12-6"
        fill="none"
        stroke="#3ddc97"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </AppIcon>
  );
}
