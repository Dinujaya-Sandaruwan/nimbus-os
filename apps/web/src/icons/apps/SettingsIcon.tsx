import { AppIcon, type IconProps } from '../AppIcon';

/** Three sliders on a slate-to-indigo gradient. */
export function SettingsIcon(props: IconProps) {
  const sliders = [
    { y: 32, knob: 62, color: '#7dd3fc' },
    { y: 50, knob: 36, color: '#c4b5fd' },
    { y: 68, knob: 54, color: '#fda4af' },
  ];
  return (
    <AppIcon {...props} label="Settings" background={['#64748b', '#3b4460', '#272d44']}>
      {sliders.map(({ y, knob, color }) => (
        <g key={y}>
          <rect x="22" y={y - 3} width="56" height="6" rx="3" fill="#fff" opacity="0.18" />
          <rect x="22" y={y - 3} width={knob - 22} height="6" rx="3" fill={color} />
          <circle cx={knob} cy={y} r="7.5" fill="#fff" />
          <circle cx={knob} cy={y} r="7.5" fill="none" stroke="#000" strokeOpacity="0.12" />
        </g>
      ))}
    </AppIcon>
  );
}
