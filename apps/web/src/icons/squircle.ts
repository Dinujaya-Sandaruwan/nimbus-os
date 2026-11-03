/**
 * Superellipse outline used for app icons: |x|^n + |y|^n = 1 with n = 5
 * gives the continuous, "soft" corners of modern icon shapes. Coordinates
 * span a 100 × 100 box with the given inset.
 */
function superellipse(inset: number, exponent = 5, steps = 96): string {
  const radius = 50 - inset;
  const points: string[] = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const cos = Math.cos(t);
    const sin = Math.sin(t);
    const x = 50 + radius * Math.sign(cos) * Math.abs(cos) ** (2 / exponent);
    const y = 50 + radius * Math.sign(sin) * Math.abs(sin) ** (2 / exponent);
    points.push(`${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return `M${points.join('L')}Z`;
}

/** Icon plate with the standard margin around it. */
export const SQUIRCLE = superellipse(6);

/** The same shape set in from the plate, for a border drawn inside it. */
export const SQUIRCLE_INSET = superellipse(11.5);
