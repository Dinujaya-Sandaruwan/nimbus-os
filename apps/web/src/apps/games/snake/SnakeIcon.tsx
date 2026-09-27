import { AppIcon, type IconProps } from '@/icons/AppIcon';

/** A coiled green snake eyeing an apple on a lawn. */
export function SnakeIcon(props: IconProps) {
  return (
    <AppIcon {...props} label="Snake" background={['#b5e37a', '#7cc043', '#3f8a1f']}>
      <path
        d="M24 74c0-9 7-12 16-12h22c9 0 14-5 14-12s-5-12-14-12H40c-8 0-12-4-12-9"
        fill="none"
        stroke="#1b5e20"
        strokeWidth="15"
        strokeLinecap="round"
      />
      <path
        d="M24 74c0-9 7-12 16-12h22c9 0 14-5 14-12s-5-12-14-12H40c-8 0-12-4-12-9"
        fill="none"
        stroke="#66bb3a"
        strokeWidth="11"
        strokeLinecap="round"
        strokeDasharray="7 5"
      />
      <path
        d="M24 74c0-9 7-12 16-12h22c9 0 14-5 14-12s-5-12-14-12H40c-8 0-12-4-12-9"
        fill="none"
        stroke="#4f9e2c"
        strokeWidth="11"
        strokeLinecap="round"
        strokeDasharray="5 7"
        strokeDashoffset="-7"
      />
      <circle cx="28" cy="26" r="9" fill="#6fc441" stroke="#1b5e20" strokeWidth="2" />
      <circle cx="24.5" cy="23.5" r="2.6" fill="#fff" />
      <circle cx="31.5" cy="23.5" r="2.6" fill="#fff" />
      <circle cx="24.5" cy="22.8" r="1.3" fill="#111" />
      <circle cx="31.5" cy="22.8" r="1.3" fill="#111" />
      <path
        d="M28 17v-5m0 0l-2.5-2.5M28 12l2.5-2.5"
        stroke="#e53935"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="70" cy="76" r="8" fill="#e53935" />
      <circle cx="77" cy="76" r="8" fill="#e53935" />
      <ellipse cx="70" cy="72" rx="2.6" ry="1.6" fill="#fff" opacity="0.6" />
      <path d="M73.5 69c0-3 1-5 3-7" stroke="#5d4037" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="79" cy="63" rx="4" ry="2" fill="#43a047" transform="rotate(-30 79 63)" />
    </AppIcon>
  );
}
