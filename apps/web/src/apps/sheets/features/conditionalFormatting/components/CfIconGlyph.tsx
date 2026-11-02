import type { ReactNode } from 'react';

import type { CfIcon } from '../../../shared/model/conditionalFormat';

import { iconInfo, type IconGlyph } from './iconCatalog';

const GOLD = '#F5B800';
const SILVER = '#C8C8C8';
const DARK = '#404040';

/** The glyph's drawing on a 16-unit square. */
function shapeOf(glyph: IconGlyph): ReactNode {
  switch (glyph.kind) {
    case 'arrow':
      return (
        <path
          d="M8 1.5 14 8h-3.5v6.5h-5V8H2z"
          fill={glyph.color}
          transform={`rotate(${String(glyph.angle)} 8 8)`}
        />
      );
    case 'flag':
      return (
        <>
          <rect x="3" y="1.5" width="1.5" height="13" fill={DARK} />
          <path d="M4.5 2h9l-2.5 3.5L13.5 9h-9z" fill={glyph.color} />
        </>
      );
    case 'circle':
      return <circle cx="8" cy="8" r="6.5" fill={glyph.color} />;
    case 'light':
      return (
        <>
          <rect x="1" y="1" width="14" height="14" rx="3.5" fill={DARK} />
          <circle cx="8" cy="8" r="5" fill={glyph.color} />
        </>
      );
    case 'diamond':
      return <path d="M8 1 15 8 8 15 1 8z" fill={glyph.color} />;
    case 'warning':
      return <path d="M8 1.5 15 14.5H1z" fill={glyph.color} />;
    case 'cross':
    case 'bang':
    case 'check': {
      const ink = glyph.ringed ? '#FFFFFF' : glyph.color;
      const mark =
        glyph.kind === 'cross' ? (
          <path d="M5 5l6 6M11 5l-6 6" stroke={ink} strokeWidth="2.2" strokeLinecap="round" />
        ) : glyph.kind === 'bang' ? (
          <>
            <path d="M8 3.8v5" stroke={ink} strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="8" cy="11.8" r="1.2" fill={ink} />
          </>
        ) : (
          <path
            d="M4.3 8.3 7 11l4.8-5.6"
            stroke={ink}
            strokeWidth="2.2"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      return (
        <>
          {glyph.ringed && <circle cx="8" cy="8" r="7" fill={glyph.color} />}
          {mark}
        </>
      );
    }
    case 'bars':
      return [0, 1, 2, 3].map((i) => (
        <rect
          key={i}
          x={1.5 + i * 3.5}
          y={11 - i * 3}
          width="2.5"
          height={3.5 + i * 3}
          fill={i < glyph.filled ? '#2F75B5' : '#D0D0D0'}
        />
      ));
    case 'quarters': {
      const turns = glyph.filled / 4;
      const angle = turns * 2 * Math.PI;
      const x = 8 + 6.5 * Math.sin(angle);
      const y = 8 - 6.5 * Math.cos(angle);
      return (
        <>
          <circle cx="8" cy="8" r="6.5" fill="#FFFFFF" stroke={DARK} strokeWidth="1" />
          {glyph.filled === 4 ? (
            <circle cx="8" cy="8" r="6.5" fill={DARK} />
          ) : (
            glyph.filled > 0 && (
              <path
                d={`M8 8V1.5A6.5 6.5 0 ${turns > 0.5 ? '1' : '0'} 1 ${x.toFixed(2)} ${y.toFixed(2)}z`}
                fill={DARK}
              />
            )
          )}
        </>
      );
    }
    case 'boxes':
      return [0, 1, 2, 3].map((i) => (
        <rect
          key={i}
          x={i % 2 ? 8.5 : 1.5}
          y={i < 2 ? 1.5 : 8.5}
          width="6"
          height="6"
          fill={i < glyph.filled ? '#2F75B5' : '#D9D9D9'}
        />
      ));
    case 'star': {
      const star = 'M8 1l2.1 4.5 4.9.6-3.6 3.4.9 4.9L8 12 3.7 14.4l.9-4.9L1 6.1l4.9-.6z';
      return (
        <>
          <path d={star} fill={SILVER} />
          {glyph.filled > 0 && (
            <path
              d={glyph.filled < 1 ? 'M8 1 5.9 5.5 1 6.1l3.6 3.4-.9 4.9L8 12z' : star}
              fill={GOLD}
            />
          )}
        </>
      );
    }
    case 'triangle':
      return <path d={glyph.up ? 'M8 3 14 12H2z' : 'M8 13 2 4h12z'} fill={glyph.color} />;
    case 'dash':
      return <rect x="2" y="6.5" width="12" height="3" fill={glyph.color} />;
  }
}

/**
 * One of Excel's conditional formatting icons, drawn as SVG; an unknown
 * icon draws an empty square of the same size.
 */
export function CfIconGlyph({ icon, size = 16 }: { icon: CfIcon; size?: number }) {
  const info = iconInfo(icon);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      role="img"
      aria-label={info?.label ?? 'No Cell Icon'}
      style={{ flex: 'none' }}
    >
      {info && shapeOf(info.glyph)}
    </svg>
  );
}
