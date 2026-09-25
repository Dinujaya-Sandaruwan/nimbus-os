import { useId, type SVGProps } from 'react';

interface NimbusLogoProps extends SVGProps<SVGSVGElement> {
  /** "gradient" for app icons and branding, "mono" for the boot screen. */
  variant?: 'gradient' | 'mono';
  size?: number;
}

/** Cloud silhouette: three overlapping circles resting on a rounded base. */
const CLOUD_SHAPES = {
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

/**
 * Compact cloud glyph for tiny sizes such as the menu bar: flatter and
 * wider than the full mark so it reads unmistakably as a cloud.
 */
export function NimbusGlyph({ size = 18, ...props }: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg
      width={size * 1.5}
      height={size}
      viewBox="0 0 24 16"
      role="img"
      aria-label="Nimbus"
      {...props}
    >
      <g fill="currentColor">
        <circle cx="7" cy="9.6" r="4.3" />
        <circle cx="12.6" cy="6.9" r="5.6" />
        <circle cx="17.8" cy="10" r="3.8" />
        <rect x="2.6" y="9.2" width="18.9" height="6" rx="3" />
      </g>
    </svg>
  );
}
