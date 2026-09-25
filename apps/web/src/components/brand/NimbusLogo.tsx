import { useId, type SVGProps } from 'react';

interface NimbusLogoProps extends SVGProps<SVGSVGElement> {
  /** "gradient" for app icons and branding, "mono" for the boot screen. */
  variant?: 'gradient' | 'mono';
  size?: number;
}

/** Cloud silhouette: three overlapping circles resting on a rounded base. */
export const CLOUD_SHAPES = {
  circles: [
    [21, 38, 12],
    [35.5, 28, 16.5],
    [48.5, 39.5, 10],
  ],
  base: { x: 9, y: 37, width: 49.5, height: 18, rx: 9 },
} as const;

/** Four-point sparkle above the cloud: the "halo" in nimbus. */
const SPARKLE =
  'M52 6.5c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6z';

/** The Nimbus mark: a soft cloud with a small sparkle. */
export function NimbusLogo({ variant = 'gradient', size = 64, ...props }: NimbusLogoProps) {
  const id = useId();
  const fill = variant === 'mono' ? 'currentColor' : `url(#${id}-fill)`;
  const { base } = CLOUD_SHAPES;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Nimbus" {...props}>
      <defs>
        <linearGradient
          id={`${id}-fill`}
          x1="8"
          y1="10"
          x2="58"
          y2="56"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="0.5" stopColor="#818cf8" />
          <stop offset="1" stopColor="#c084fc" />
        </linearGradient>
      </defs>
      <g fill={fill}>
        {CLOUD_SHAPES.circles.map(([cx, cy, r]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
        ))}
        <rect x={base.x} y={base.y} width={base.width} height={base.height} rx={base.rx} />
      </g>
      <path d={SPARKLE} fill={variant === 'mono' ? 'currentColor' : '#fde68a'} />
    </svg>
  );
}
