import { AppIcon, type IconProps } from './AppIcon';
import { Monogram, type MonogramLetters } from './Monogram';
import { SQUIRCLE_INSET } from './squircle';

interface MonogramIconProps extends IconProps {
  label: string;
  letters: MonogramLetters;
  /** The saturated colour of the letters and the inset border. */
  color: string;
  /** The very dark plate, top to bottom. */
  background: string[];
}

/** The creative apps' family: a dark plate, a thin bright inset border and two letters. */
export function MonogramIcon({ label, letters, color, background, ...props }: MonogramIconProps) {
  return (
    <AppIcon {...props} label={label} background={background} gloss={false}>
      <path d={SQUIRCLE_INSET} fill="none" stroke={color} strokeWidth="2.4" />
      <Monogram letters={letters} cx={50} cy={50} capHeight={35} fill={color} />
    </AppIcon>
  );
}
