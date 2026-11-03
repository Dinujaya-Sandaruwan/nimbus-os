import { useId } from 'react';

export type SpecialFolder =
  | 'home'
  | 'desktop'
  | 'documents'
  | 'downloads'
  | 'books'
  | 'music'
  | 'pictures'
  | 'videos'
  | 'trash'
  | 'root'
  | 'applications';

/** Glyphs embossed on special folders, drawn in a 24×24 box. */
const GLYPHS: Record<SpecialFolder, string> = {
  home: 'M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z',
  desktop: 'M4 6h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zm5 13h6M12 17v2',
  documents: 'M7 4h7l4 4v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm2 8h6m-6 3h6',
  downloads: 'M12 4v11m-5-5 5 5 5-5M5 20h14',
  books: 'M12 7c-2-1.5-5-2-8-1.5V18c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5.5C17 5 14 5.5 12 7zm0 0v12.5',
  music:
    'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zm10-2a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  pictures: 'M4 6h16v12H4zm0 9 4.5-4.5L13 15l3-3 4 4M15.5 9.5h.01',
  videos: 'M4 7h11v10H4zm11 3.5 5-3v9l-5-3',
  trash: 'M5 7h14M10 7V5h4v2m-7 0 1 12h8l1-12',
  root: 'M5 7h14v10H5zm2 7h.01M9 14h8',
  applications: 'M5 5h5v5H5zm9 0h5v5h-5zM5 14h5v5H5zm9 0h5v5h-5z',
};

interface FolderIconProps {
  size?: number;
  special?: SpecialFolder;
  /** Shown with an arrow badge when the folder is a symbolic link. */
  alias?: boolean;
}

/** A soft blue folder, optionally embossed with a symbol. */
export function FolderIcon({ size = 64, special, alias = false }: FolderIconProps) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id={`${id}-back`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5eb3f8" />
          <stop offset="1" stopColor="#3d8fe8" />
        </linearGradient>
        <linearGradient id={`${id}-front`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8fd0ff" />
          <stop offset="1" stopColor="#56a8f5" />
        </linearGradient>
        <filter id={`${id}-shadow`} x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="1" stdDeviation="0.8" floodOpacity="0.25" />
        </filter>
      </defs>
      <g filter={`url(#${id}-shadow)`}>
        <path
          d="M6 16a4 4 0 0 1 4-4h12.3a4 4 0 0 1 3 1.4l2.3 2.6H54a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z"
          fill={`url(#${id}-back)`}
        />
        <rect x="9" y="19" width="46" height="10" rx="2" fill="#fff" opacity="0.85" />
        <path
          d="M5 25.5a3.5 3.5 0 0 1 3.5-3.5h47a3.5 3.5 0 0 1 3.5 3.5L57 49a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4z"
          fill={`url(#${id}-front)`}
        />
        <path d="M6 26h52" stroke="#fff" strokeOpacity="0.45" strokeWidth="1" />
      </g>
      {special && (
        <g
          transform="translate(20 27.5) scale(1)"
          fill="none"
          stroke="#2f73c9"
          strokeOpacity="0.8"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={GLYPHS[special]} />
        </g>
      )}
      {alias && <AliasBadge />}
    </svg>
  );
}

export function AliasBadge() {
  return (
    <g transform="translate(4 42)">
      <rect width="16" height="16" rx="4" fill="#fff" stroke="#b9c0cc" strokeWidth="0.8" />
      <path
        d="M5 11V8.5A2.5 2.5 0 0 1 7.5 6H11m-2.5-2.5L11 6 8.5 8.5"
        fill="none"
        stroke="#1f2937"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}
