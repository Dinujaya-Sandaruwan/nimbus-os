import { useId } from 'react';

import type { FileCategory } from '@/system/fs/types';

import { AliasBadge } from './FolderIcon';

const BAND: Partial<Record<FileCategory, string>> = {
  text: '#8b95a7',
  markdown: '#4b5563',
  code: '#7c5cff',
  data: '#16a34a',
  pdf: '#ef4444',
  ebook: '#b45309',
  audio: '#ec4899',
  video: '#f97316',
  'video-project': '#7c3aed',
  archive: '#a16207',
  web: '#0ea5e9',
  image: '#10b981',
  design: '#2f6fed',
  document: '#2b579a',
  spreadsheet: '#217346',
  presentation: '#c43e1c',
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
      return (
        <>
          <rect
            x="19"
            y="20"
            width="26"
            height="12"
            rx="1.5"
            stroke={BAND['video-project']}
            {...stroke}
          />
          <path
            d="M24 32l-2 4m8-4-2 4m8-4-2 4m8-4-2 4"
            stroke={BAND['video-project']}
            {...stroke}
          />
          <path d="M20 40h10m3 0h11" stroke={BAND['video-project']} {...stroke} />
        </>
      );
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
      return (
        <>
          <path d="M32 21l12 6-12 6-12-6z" stroke={BAND.design} {...stroke} fill="#dbe7ff" />
          <path d="M20 32l12 6 12-6" stroke={BAND.design} {...stroke} />
        </>
      );
    case 'document':
      return (
        <>
          <path d="M20 21l3 12 3-9 3 9 3-12" stroke={BAND.document} {...stroke} strokeWidth={1.8} />
          <g stroke="#b6bfcd" strokeWidth="2" strokeLinecap="round">
            <path d="M36 22h8M36 27h8M36 32h8M20 38h24" />
          </g>
        </>
      );
    case 'presentation':
      return (
        <>
          <rect x="19" y="20" width="26" height="17" rx="1.5" fill="#fbe7df" stroke={BAND.presentation} strokeWidth="1.2" />
          <path d="M22 25h20M22 29h14" stroke={BAND.presentation} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M32 37v4m-4 0h8" stroke={BAND.presentation} strokeWidth="1.4" strokeLinecap="round" />
        </>
      );
    case 'spreadsheet':
      return (
        <>
          <rect x="19" y="20" width="26" height="19" rx="1.5" fill="#e3f1e8" />
          <path d="M19 20h26v5H19z" fill={BAND.spreadsheet} />
          <g stroke={BAND.spreadsheet} strokeWidth="1.2">
            <path d="M19 31.5h26M28 25v14M37 25v14" />
            <rect x="19.6" y="20.6" width="24.8" height="17.8" rx="1.2" fill="none" />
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
