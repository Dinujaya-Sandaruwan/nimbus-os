import type { SVGProps } from 'react';

import { PRODUCT_NAME } from './brand';
import { MARK, SINHALA_NAME, WORDMARK, type BrandShape } from './logo-paths';

interface LogoProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

const Shape = ({ d, x = 0, y = 0 }: { d: string; x?: number; y?: number }) => (
  <path
    d={d}
    fill="currentColor"
    fillRule="evenodd"
    transform={x || y ? `translate(${x} ${y})` : undefined}
  />
);

/**
 * The papaya, centred in a square so it drops in wherever a square icon goes.
 * It takes the text colour around it: black on light, white on dark.
 */
export function PepolLogo({ size = 64, ...props }: LogoProps) {
  const inset = (MARK.height - MARK.width) / 2;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`${-inset} 0 ${MARK.height} ${MARK.height}`}
      role="img"
      aria-label={PRODUCT_NAME}
      {...props}
    >
      <Shape d={MARK.d} />
    </svg>
  );
}

/** The papaya with no space around it, for tight spots like the menu bar. `size` is its height. */
export function PepolGlyph({ size = 16, ...props }: LogoProps) {
  return (
    <svg
      width={(size * MARK.width) / MARK.height}
      height={size}
      viewBox={`0 0 ${MARK.width} ${MARK.height}`}
      role="img"
      aria-label={PRODUCT_NAME}
      {...props}
    >
      <Shape d={MARK.d} />
    </svg>
  );
}

const piecesOfLockup: BrandShape[] = [MARK, WORDMARK, SINHALA_NAME];

/** Papaya, name and Sinhala name, as drawn in the artwork. `size` is its height. */
export function PepolLockup({ size = 200, ...props }: LogoProps) {
  const left = Math.min(...piecesOfLockup.map((piece) => piece.x));
  const top = Math.min(...piecesOfLockup.map((piece) => piece.y));
  const width = Math.max(...piecesOfLockup.map((piece) => piece.x + piece.width)) - left;
  const height = Math.max(...piecesOfLockup.map((piece) => piece.y + piece.height)) - top;
  return (
    <svg
      width={(size * width) / height}
      height={size}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={PRODUCT_NAME}
      {...props}
    >
      {piecesOfLockup.map((piece) => (
        <Shape key={piece.x} d={piece.d} x={piece.x - left} y={piece.y - top} />
      ))}
    </svg>
  );
}
