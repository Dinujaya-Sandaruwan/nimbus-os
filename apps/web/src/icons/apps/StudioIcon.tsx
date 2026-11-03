import type { IconProps } from '../AppIcon';
import { MonogramIcon } from '../MonogramIcon';

export function StudioIcon(props: IconProps) {
  return (
    <MonogramIcon
      {...props}
      label="Studio"
      letters="St"
      color="#4fd9ff"
      background={['#07222f', '#03141d']}
    />
  );
}
