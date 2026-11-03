import type { IconProps } from '../AppIcon';
import { OfficeIcon, type OfficePalette } from '../OfficeIcon';

const PALETTE: OfficePalette = {
  tile: ['#f8602f', '#b22c0e'],
  sheet: ['#ffa97c', '#f4693c'],
  back: ['#d9481d', '#a83413'],
  fold: '#ffe6d9',
};

/** Layered slides with a rising chart behind an orange-red tile. */
export function SlidesIcon(props: IconProps) {
  return (
    <OfficeIcon {...props} label="Slides" letter="S" palette={PALETTE}>
      {(id) => (
        <>
          <rect x="36" y="10" width="58" height="46" rx="6" fill={`url(#${id}-back)`} />
          <path
            d="M36 22h44l14 14v40a6 6 0 0 1-6 6H36a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6z"
            fill={`url(#${id}-sheet)`}
          />
          <path d="M80 22v8a6 6 0 0 0 6 6h8z" fill={PALETTE.fold} />
          <g fill="#fff" fillOpacity="0.95">
            <rect x="63" y="60" width="6" height="14" rx="1.5" />
            <rect x="72" y="52" width="6" height="22" rx="1.5" />
            <rect x="81" y="44" width="6" height="30" rx="1.5" />
          </g>
          <path
            d="M38 28h24"
            stroke="#fff"
            strokeOpacity="0.92"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
        </>
      )}
    </OfficeIcon>
  );
}
