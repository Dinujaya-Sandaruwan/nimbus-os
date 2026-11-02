/** Text set vertically, one letter under another, as `.xlsx` writes it. */
export const VERTICAL_TEXT = 255;

/** The Orientation dial's centre and radius, in its 120 by 132 viewBox. */
export const CX = 18;
export const CY = 66;
export const R = 58;

/** A point on the dial at `degrees` (0 pointing right, up positive), `radius` from its centre. */
export const dialPoint = (degrees: number, radius: number) => {
  const rad = (degrees * Math.PI) / 180;
  return { x: CX + radius * Math.cos(rad), y: CY - radius * Math.sin(rad) };
};

/** The angle a point on the dial stands for, whole degrees from -90 to 90. */
export function dialAngle(x: number, y: number): number {
  const degrees = Math.round((Math.atan2(CY - y, Math.max(0, x - CX)) * 180) / Math.PI);
  return Math.max(-90, Math.min(90, degrees));
}
