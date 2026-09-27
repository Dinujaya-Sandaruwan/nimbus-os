import { AppIcon, type IconProps } from '@/icons/AppIcon';

/** Puff, a little cloud in a red scarf, hopping over a grassy ledge for a coin. */
export function PlatformerIcon(props: IconProps) {
  return (
    <AppIcon {...props} label="Cloud Hopper" background={['#bfe6ff', '#6cb8f4', '#2f7fd6']}>
      <rect x="0" y="74" width="100" height="26" fill="#9a5b2e" />
      <rect x="0" y="74" width="100" height="7" fill="#62c048" />
      <rect x="0" y="74" width="100" height="2" fill="#a4e67c" />
      <rect x="14" y="86" width="6" height="3" fill="#7a4420" />
      <rect x="58" y="90" width="8" height="3" fill="#7a4420" />
      <rect x="82" y="84" width="5" height="3" fill="#b27040" />
      <circle cx="72" cy="30" r="8" fill="#c98a10" />
      <ellipse cx="72" cy="30" rx="6.2" ry="8" fill="#ffc93c" />
      <rect x="71" y="25" width="2" height="10" rx="1" fill="#e0a020" />
      <ellipse cx="69.5" cy="27" rx="1.4" ry="3" fill="#fff1b0" />
      <circle cx="24" cy="66" r="4" fill="#fff" opacity="0.7" />
      <circle cx="17" cy="70" r="3" fill="#fff" opacity="0.5" />
      <g stroke="#27325c" strokeWidth="3" strokeLinejoin="round">
        <path
          d="M31 60c-6 0-9-5-7-10 1-4 5-6 8-5 0-7 7-12 14-10 3-5 11-6 15-1 6-1 11 4 10 10 5 2 6 9 2 13-1 2-3 3-5 3z"
          fill="#fff"
        />
      </g>
      <path d="M28 55c-1-3 0-6 3-8" stroke="#dde6fa" strokeWidth="3" strokeLinecap="round" />
      <rect
        x="27"
        y="56"
        width="45"
        height="6"
        rx="2"
        fill="#e84a4a"
        stroke="#27325c"
        strokeWidth="2"
      />
      <path d="M33 60l-8 9 6 1 5-8z" fill="#e84a4a" stroke="#27325c" strokeWidth="2" />
      <ellipse cx="55" cy="46" rx="2" ry="3" fill="#1b1f3b" />
      <ellipse cx="63" cy="46" rx="2" ry="3" fill="#1b1f3b" />
      <circle cx="51" cy="51" r="2" fill="#ff9db5" />
      <circle cx="67" cy="51" r="2" fill="#ff9db5" />
      <ellipse cx="42" cy="67" rx="5" ry="3" fill="#3d2f63" />
      <ellipse cx="58" cy="67" rx="5" ry="3" fill="#3d2f63" />
    </AppIcon>
  );
}
