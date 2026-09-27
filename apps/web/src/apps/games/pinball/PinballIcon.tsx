import { AppIcon, type IconProps } from '@/icons/AppIcon';

/** A chrome ball above a pair of flippers, against a ringed planet at night. */
export function PinballIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Space Pinball"
      background={['#3b1f78', '#1b1147', '#07061a']}
      defs={(id) => (
        <>
          <radialGradient id={`${id}-ball`} cx="0.36" cy="0.32" r="0.7">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.3" stopColor="#dfe5ee" />
            <stop offset="0.7" stopColor="#7d879a" />
            <stop offset="1" stopColor="#1c1f2a" />
          </radialGradient>
          <radialGradient id={`${id}-planet`} cx="0.35" cy="0.3" r="0.8">
            <stop offset="0" stopColor="#ff9fd0" />
            <stop offset="0.55" stopColor="#c2338a" />
            <stop offset="1" stopColor="#3d0b3a" />
          </radialGradient>
          <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#7cf3ff" stopOpacity="0.55" />
            <stop offset="1" stopColor="#7cf3ff" stopOpacity="0" />
          </radialGradient>
        </>
      )}
    >
      {(id) => (
        <>
          <circle cx="18" cy="16" r="1.2" fill="#fff" opacity="0.8" />
          <circle cx="84" cy="22" r="1" fill="#fff" opacity="0.7" />
          <circle cx="50" cy="10" r="0.8" fill="#fff" opacity="0.6" />
          <circle cx="12" cy="50" r="0.9" fill="#fff" opacity="0.6" />
          <circle cx="90" cy="52" r="1.1" fill="#fff" opacity="0.7" />
          <circle cx="66" cy="32" r="16" fill={`url(#${id}-planet)`} />
          <ellipse
            cx="66"
            cy="32"
            rx="26"
            ry="6"
            fill="none"
            stroke="#ffd166"
            strokeWidth="2.4"
            transform="rotate(-18 66 32)"
            opacity="0.9"
          />
          <circle cx="38" cy="50" r="18" fill={`url(#${id}-glow)`} />
          <circle cx="38" cy="50" r="10" fill={`url(#${id}-ball)`} />
          <path d="M14 74 L44 86" stroke="#c62828" strokeWidth="11" strokeLinecap="round" />
          <path d="M14 74 L44 86" stroke="#f1f3f8" strokeWidth="6.5" strokeLinecap="round" />
          <path d="M86 74 L56 86" stroke="#c62828" strokeWidth="11" strokeLinecap="round" />
          <path d="M86 74 L56 86" stroke="#f1f3f8" strokeWidth="6.5" strokeLinecap="round" />
          <circle cx="14" cy="74" r="2" fill="#6d7686" />
          <circle cx="86" cy="74" r="2" fill="#6d7686" />
        </>
      )}
    </AppIcon>
  );
}
