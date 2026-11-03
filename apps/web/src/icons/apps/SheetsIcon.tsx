import type { IconProps } from '../AppIcon';
import { OfficeIcon, type OfficePalette } from '../OfficeIcon';

const PALETTE: OfficePalette = {
  tile: ['#17b26a', '#08693c'],
  sheet: ['#6fe0a8', '#24ad6b'],
  back: ['#128a52', '#0a5f39'],
  fold: '#d6f8e6',
};

/** Pale cells: a header row, then two columns of them beside the tile. */
const CELLS = [
  [37, 22, 12, 8],
  [51, 22, 12, 8],
  [63, 40, 9, 9],
  [75, 40, 9, 9],
  [63, 52, 9, 9],
  [75, 52, 9, 9],
  [63, 64, 9, 9],
  [75, 64, 9, 9],
  [63, 76, 9, 9],
  [75, 76, 9, 9],
] as const;

/** A folded sheet of cells behind a green tile. */
export function SheetsIcon(props: IconProps) {
  return (
    <OfficeIcon {...props} label="Sheets" letter="S" palette={PALETTE}>
      {(id) => (
        <>
          <rect x="38" y="6" width="56" height="80" rx="6" fill={`url(#${id}-back)`} />
          <path
            d="M36 14h30l22 22v52a6 6 0 0 1-6 6H36a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6z"
            fill={`url(#${id}-sheet)`}
          />
          <path d="M66 14v16a6 6 0 0 0 6 6h16z" fill={PALETTE.fold} />
          <g fill="#fff" fillOpacity="0.9">
            {CELLS.map(([x, y, width, height]) => (
              <rect key={`${x}-${y}`} x={x} y={y} width={width} height={height} rx="1.5" />
            ))}
          </g>
        </>
      )}
    </OfficeIcon>
  );
}
