import type { IconProps } from '../AppIcon';
import { MonogramIcon } from '../MonogramIcon';

export function MontageIcon(props: IconProps) {
  return (
    <MonogramIcon
      {...props}
      label="Montage"
      letters="Mt"
      color="#ef8bff"
      background={['#260a3a', '#170522']}
    />
  );
}
