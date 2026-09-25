import { useId, type SVGProps } from 'react';

interface NimbusLogoProps extends SVGProps<SVGSVGElement> {
  /** "gradient" for app icons and branding, "mono" for the boot screen. */
  variant?: 'gradient' | 'mono';
  size?: number;
}

/**
 * The Nimbus mark: a soft cloud built from three overlapping circles
 * resting on a rounded base, with a crescent highlight.
 */
export function NimbusLogo({ variant = 'gradient', size = 64, ...props }: NimbusLogoProps) {
  const id = useId();
  const fill = variant === 'mono' ? 'currentColor' : `url(#${id}-fill)`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Nimbus" {...props}>
      <defs>
        <linearGradient
          id={`${id}-fill`}
          x1="8"
          y1="12"
          x2="56"
          y2="52"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="0.5" stopColor="#818cf8" />
          <stop offset="1" stopColor="#c084fc" />
        </linearGradient>
      </defs>
      <g fill={fill}>
        <circle cx="23" cy="34" r="10.5" />
        <circle cx="36.5" cy="27" r="14" />
        <circle cx="47" cy="36.5" r="8.5" />
        <rect x="11" y="33" width="44" height="17" rx="8.5" />
      </g>
      <path
        d="M30.2 20.4a10 10 0 0 1 13.4 3.1"
        fill="none"
        stroke={variant === 'mono' ? 'rgb(0 0 0 / 0.35)' : 'rgb(255 255 255 / 0.65)'}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
