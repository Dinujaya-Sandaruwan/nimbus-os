import { BORDER_CHOICES, type BorderChoice, type BorderSide } from './borders';

/** Where each side's line runs in the 16px icon. */
const LINES: Record<BorderSide, string> = {
  top: 'M2.5 2.5h11',
  bottom: 'M2.5 13.5h11',
  left: 'M2.5 2.5v11',
  right: 'M13.5 2.5v11',
  between: 'M2.5 8h11',
};

/** Word's border glyph: a dotted grid with the chosen sides drawn solid. */
export function BorderIcon({ choice }: { choice: BorderChoice }) {
  const { sides } = BORDER_CHOICES[choice];
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M2.5 2.5h11v11h-11zM2.5 8h11M8 2.5v11"
        stroke="currentColor"
        strokeOpacity={0.45}
        strokeDasharray="1 1.5"
      />
      {sides.map((side) => (
        <path key={side} d={LINES[side]} stroke="currentColor" strokeWidth={1.5} />
      ))}
    </svg>
  );
}
