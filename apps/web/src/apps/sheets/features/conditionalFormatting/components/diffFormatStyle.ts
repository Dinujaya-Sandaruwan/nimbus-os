import type { CSSProperties } from 'react';

import type { OfficeTheme } from '@/components/office/theme';

import type { DiffFormat } from '../../../shared/model/conditionalFormat';
import type { BorderEdge } from '../../../shared/model/styles';
import { resolveColor } from '../logic/colors';

const DASHES: Record<string, string> = {
  dotted: 'dotted',
  hair: 'dotted',
  dashed: 'dashed',
  double: 'double',
};

function edge(border: BorderEdge | undefined, theme: OfficeTheme): string | undefined {
  if (!border) return undefined;
  const width = border.style === 'medium' ? 2 : border.style === 'thick' ? 3 : 1;
  return `${String(border.style === 'double' ? 3 : width)}px ${DASHES[border.style] ?? 'solid'} ${resolveColor(border.color, theme.colors)}`;
}

/** The CSS a DiffFormat draws text with, for previews. */
export function diffFormatStyle(format: DiffFormat | undefined, theme: OfficeTheme): CSSProperties {
  if (!format) return {};
  const lines = [
    format.underline && format.underline !== 'none' ? 'underline' : '',
    format.strike ? 'line-through' : '',
  ].filter(Boolean);
  return {
    color:
      format.fontColor === undefined ? undefined : resolveColor(format.fontColor, theme.colors),
    fontWeight: format.bold === undefined ? undefined : format.bold ? 700 : 400,
    fontStyle: format.italic === undefined ? undefined : format.italic ? 'italic' : 'normal',
    textDecorationLine: lines.length ? lines.join(' ') : undefined,
    textDecorationStyle: format.underline?.startsWith('double') ? 'double' : undefined,
    background: format.fill ? resolveColor(format.fill.color, theme.colors) : undefined,
    borderTop: edge(format.borderTop, theme),
    borderBottom: edge(format.borderBottom, theme),
    borderLeft: edge(format.borderLeft, theme),
    borderRight: edge(format.borderRight, theme),
  };
}
