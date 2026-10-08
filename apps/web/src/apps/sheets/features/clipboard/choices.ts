import {
  ArrowRightLeft,
  Brush,
  ClipboardPaste,
  ClipboardType,
  Hash,
  Layers,
  Link,
  MoveHorizontal,
  Paintbrush,
  Percent,
  SquareDashed,
  SquareFunction,
  type LucideIcon,
} from 'lucide-react';

import type { PasteOptions } from './paste';

/** One of the ways to paste the Paste menu and Paste Options offer. */
export interface PasteChoice {
  id: string;
  label: string;
  group: 'Paste' | 'Paste Values' | 'Other Paste Options';
  options: PasteOptions;
  icon: LucideIcon;
}

/** The ways to paste what Sheets copied, in Excel's order. */
export const PASTE_CHOICES: readonly PasteChoice[] = [
  { id: 'paste', label: 'Paste', group: 'Paste', options: {}, icon: ClipboardPaste },
  {
    id: 'formulas',
    label: 'Formulas',
    group: 'Paste',
    options: { what: 'formulas' },
    icon: SquareFunction,
  },
  {
    id: 'formulasNumbers',
    label: 'Formulas & Number Formatting',
    group: 'Paste',
    options: { what: 'formulasAndNumberFormats' },
    icon: Percent,
  },
  {
    id: 'keepSource',
    label: 'Keep Source Formatting',
    group: 'Paste',
    options: { what: 'allSourceTheme' },
    icon: Paintbrush,
  },
  {
    id: 'noBorders',
    label: 'No Borders',
    group: 'Paste',
    options: { what: 'allExceptBorders' },
    icon: SquareDashed,
  },
  {
    id: 'keepWidths',
    label: 'Keep Source Column Widths',
    group: 'Paste',
    options: { keepWidths: true },
    icon: MoveHorizontal,
  },
  {
    id: 'transpose',
    label: 'Transpose',
    group: 'Paste',
    options: { transpose: true },
    icon: ArrowRightLeft,
  },
  {
    id: 'values',
    label: 'Values',
    group: 'Paste Values',
    options: { what: 'values' },
    icon: ClipboardType,
  },
  {
    id: 'valuesNumbers',
    label: 'Values & Number Formatting',
    group: 'Paste Values',
    options: { what: 'valuesAndNumberFormats' },
    icon: Hash,
  },
  {
    id: 'valuesSource',
    label: 'Values & Source Formatting',
    group: 'Paste Values',
    options: { what: 'valuesAndSourceFormatting' },
    icon: Brush,
  },
  {
    id: 'formatting',
    label: 'Formatting',
    group: 'Other Paste Options',
    options: { what: 'formats' },
    icon: Layers,
  },
  {
    id: 'link',
    label: 'Paste Link',
    group: 'Other Paste Options',
    options: { link: true },
    icon: Link,
  },
];

/** The ways to paste what another app copied. */
export const OUTSIDE_CHOICES: readonly PasteChoice[] = [
  {
    id: 'keepSource',
    label: 'Keep Source Formatting',
    group: 'Paste',
    options: {},
    icon: Paintbrush,
  },
  {
    id: 'matchDestination',
    label: 'Match Destination Formatting',
    group: 'Paste',
    options: { what: 'values' },
    icon: ClipboardType,
  },
];

/** The choice `options` amount to, to show it picked. */
export function choiceOf(
  choices: readonly PasteChoice[],
  options: PasteOptions,
): PasteChoice | undefined {
  const key = (each: PasteOptions) =>
    JSON.stringify([
      each.what ?? 'all',
      !!each.transpose,
      !!each.link,
      !!each.keepWidths,
      each.operation ?? 'none',
      !!each.skipBlanks,
    ]);
  return choices.find((choice) => key(choice.options) === key(options));
}
