import { AppIcon, type IconProps } from '../AppIcon';

export function WebIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Web"
      background={['#6ee7ff', '#3b82f6', '#4338ca']}
      defs={(id) => (
        <radialGradient id={`${id}-globe`} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d6e6ff" />
        </radialGradient>
      )}
    >
      {(id) => (
        <>
          <circle cx="50" cy="50" r="27" fill={`url(#${id}-globe)`} />
          <g fill="none" stroke="#3b82f6" strokeWidth="2.6" opacity="0.8">
            <ellipse cx="50" cy="50" rx="11" ry="27" />
            <path d="M23 50h54M27 36h46M27 64h46" />
          </g>
          <ellipse
            cx="50"
            cy="50"
            rx="40"
            ry="12"
            fill="none"
            stroke="#fde68a"
            strokeWidth="3.5"
            transform="rotate(-24 50 50)"
          />
          <circle cx="84" cy="36" r="4" fill="#fde68a" />
        </>
      )}
    </AppIcon>
  );
}
