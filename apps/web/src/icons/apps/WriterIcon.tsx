import type { IconProps } from '../AppIcon';
import { OfficeIcon, type OfficePalette } from '../OfficeIcon';

const PALETTE: OfficePalette = {
  tile: ['#2375f0', '#0e3fae'],
  sheet: ['#72baff', '#2f82ee'],
  back: ['#1c5fce', '#123f9c'],
  fold: '#d5eaff',
};

/** A folded page of text behind a blue tile. */
export function WriterIcon(props: IconProps) {
  return (
    <OfficeIcon {...props} label="Writer" letter="W" palette={PALETTE}>
      {(id) => (
        <>
          <rect x="38" y="6" width="56" height="80" rx="6" fill={`url(#${id}-back)`} />
          <path
            d="M36 14h30l22 22v52a6 6 0 0 1-6 6H36a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6z"
            fill={`url(#${id}-sheet)`}
          />
          <path d="M66 14v16a6 6 0 0 0 6 6h16z" fill={PALETTE.fold} />
          <path
            d="M38 25h20M64 46h16M64 58h16M64 70h16"
            stroke="#fff"
            strokeOpacity="0.92"
            strokeWidth="4.6"
            strokeLinecap="round"
            fill="none"
          />
        </>
      )}
    </OfficeIcon>
  );
}
