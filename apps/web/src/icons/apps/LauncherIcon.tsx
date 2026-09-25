import { AppIcon, type IconProps } from '../AppIcon';

const TILES = [
  '#ff6b6b',
  '#ffb347',
  '#ffe066',
  '#6be3a1',
  '#5ccfe6',
  '#6d9cff',
  '#a78bfa',
  '#f472b6',
  '#9ca3af',
];

export function LauncherIcon(props: IconProps) {
  return (
    <AppIcon {...props} label="Launcher" background={['#4b5063', '#262935']}>
      {TILES.map((color, i) => (
        <rect
          key={color}
          x={24 + (i % 3) * 19}
          y={24 + Math.floor(i / 3) * 19}
          width="14"
          height="14"
          rx="4"
          fill={color}
        />
      ))}
    </AppIcon>
  );
}
