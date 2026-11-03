import { useId } from 'react';

import type { FileCategory } from '@/system/fs/types';

import { Monogram, type MonogramLetters } from '../Monogram';

import { AliasBadge } from './FolderIcon';

const WRITER_BLUE = '#1c66dc';
const SHEETS_GREEN = '#0f8f55';
const SLIDES_RED = '#e3522a';

const BAND: Partial<Record<FileCategory, string>> = {
  text: '#8b95a7',
  markdown: '#4b5563',
  code: '#7c5cff',
  data: '#16a34a',
  pdf: '#ef4444',
  ebook: '#b45309',
  audio: '#ec4899',
  video: '#f97316',
  'video-project': '#a03fc2',
  archive: '#a16207',
  web: '#0ea5e9',
  image: '#10b981',
  design: '#0e7fa6',
  document: WRITER_BLUE,
  spreadsheet: SHEETS_GREEN,
  presentation: SLIDES_RED,
  executable: '#111827',
  unknown: '#9ca3af',
};

interface DocumentIconProps {
  size?: number;
  category: FileCategory;
  /** Short label printed on the page, usually the extension. */
  label?: string;
  alias?: boolean;
}

/** A sheet of paper with a folded corner and a coloured type band. */
export function DocumentIcon({ size = 64, category, label, alias = false }: DocumentIconProps) {
  const id = useId().replace(/:/g, '');
  const band = BAND[category] ?? '#9ca3af';
  const text = (label ?? '').slice(0, 4).toUpperCase();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id={`${id}-page`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#f1f4f9" />
        </linearGradient>
        <filter id={`${id}-shadow`} x="-20%" y="-10%" width="140%" height="130%">
          <feDropShadow dx="0" dy="1" stdDeviation="0.9" floodOpacity="0.28" />
        </filter>
      </defs>
      <g filter={`url(#${id}-shadow)`}>
        <path
          d="M14 5h26l12 12v40a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"
          fill={`url(#${id}-page)`}
        />
        <path d="M40 5v10a2 2 0 0 0 2 2h10z" fill="#dfe4ec" />
      </g>
      <Glyph category={category} />
      {text && (
        <>
          <rect x="12" y="44" width="40" height="11" fill={band} />
          <text
            x="32"
            y="52.3"
            textAnchor="middle"
            fontFamily="Inter Variable, Inter, sans-serif"
            fontWeight="700"
            fontSize="7.5"
            letterSpacing="0.5"
            fill="#fff"
          >
            {text}
          </text>
        </>
      )}
      {alias && <AliasBadge />}
    </svg>
  );
}

/** The office apps' tile, small: a saturated square with a white initial. */
function InitialTile({ letter, color }: { letter: MonogramLetters; color: string }) {
  return (
    <>
      <rect x="15.5" y="18.5" width="20" height="20" rx="3.5" fill={color} />
      <Monogram
        letters={letter}
        cx={25.5}
        cy={28.5}
        capHeight={letter === 'W' ? 10.5 : 12}
        fill="#fff"
      />
    </>
  );
}

/** The creative apps' plate, small: dark with a bright border and two letters. */
function AppBadge({
  letters,
  color,
  plate,
}: {
  letters: MonogramLetters;
  color: string;
  plate: string;
}) {
  return (
    <>
      <rect
        x="19.5"
        y="17.5"
        width="25"
        height="23"
        rx="4.5"
        fill={plate}
        stroke={color}
        strokeWidth="1"
      />
      <Monogram letters={letters} cx={32} cy={29} capHeight={11} fill={color} />
    </>
  );
}

function Glyph({ category }: { category: FileCategory }) {
  const stroke = {
    fill: 'none',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  switch (category) {
    case 'code':
    case 'web':
      return <path d="M27 24l-6 6 6 6m10-12 6 6-6 6" stroke={BAND[category]} {...stroke} />;
    case 'audio':
      return (
        <path
          d="M28 36V22l10-2v13m-10 3a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm10-3a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"
          stroke={BAND.audio}
          {...stroke}
        />
      );
    case 'video':
      return <path d="M21 22h14v14H21zm14 5 7-4v12l-7-4" stroke={BAND.video} {...stroke} />;
    case 'video-project':
      return <AppBadge letters="Mt" color="#ef8bff" plate="#260a3a" />;
    case 'archive':
      return <path d="M32 12v4m0 3v4m0 3v4m-3 2h6v5h-6z" stroke={BAND.archive} {...stroke} />;
    case 'executable':
      return (
        <>
          <rect x="19" y="20" width="26" height="18" rx="2" fill="#1f2937" />
          <path d="M23 26l4 3-4 3m6 1h6" stroke="#7ee2a8" {...stroke} strokeWidth={1.6} />
        </>
      );
    case 'ebook':
      return (
        <path
          d="M32 23c-3-2-7-2.5-11-2v15c4-.5 8 0 11 2 3-2 7-2.5 11-2V21c-4-.5-8 0-11 2zm0 0v15"
          stroke={BAND.ebook}
          {...stroke}
          strokeWidth={1.6}
        />
      );
    case 'pdf':
      return (
        <path
          d="M22 36c4-8 7-14 7-16s-2-2-2 0 5 11 13 13c2 0 2-2 0-2-4 0-11 2-17 6"
          stroke={BAND.pdf}
          {...stroke}
          strokeWidth={1.6}
        />
      );
    case 'image':
      return (
        <>
          <rect x="19" y="20" width="26" height="18" rx="2" fill="#dcfce7" />
          <path d="M19 34l7-7 5 5 4-3 10 8" stroke={BAND.image} {...stroke} />
          <circle cx="38" cy="25" r="2" fill="#f59e0b" />
        </>
      );
    case 'design':
      return <AppBadge letters="St" color="#4fd9ff" plate="#07222f" />;
    case 'document':
      return (
        <>
          <InitialTile letter="W" color={WRITER_BLUE} />
          <g stroke="#b6bfcd" strokeWidth="2" strokeLinecap="round">
            <path d="M40 22h7M40 28h7M40 34h7" />
          </g>
        </>
      );
    case 'presentation':
      return (
        <>
          <InitialTile letter="S" color={SLIDES_RED} />
          <g fill={SLIDES_RED}>
            <rect x="39" y="32" width="2.6" height="6" rx="0.6" />
            <rect x="43" y="27" width="2.6" height="11" rx="0.6" />
            <rect x="47" y="21" width="2.6" height="17" rx="0.6" />
          </g>
        </>
      );
    case 'spreadsheet':
      return (
        <>
          <InitialTile letter="S" color={SHEETS_GREEN} />
          <g fill={SHEETS_GREEN} fillOpacity="0.45">
            {[20, 25.5, 31].flatMap((y) =>
              [39.5, 44.5].map((x) => (
                <rect key={`${x}-${y}`} x={x} y={y} width="3.8" height="4.2" rx="0.6" />
              )),
            )}
          </g>
        </>
      );
    default:
      return (
        <g stroke="#b6bfcd" strokeWidth="2" strokeLinecap="round">
          <path d="M20 22h16M20 27h22M20 32h22M20 37h14" />
        </g>
      );
  }
}
