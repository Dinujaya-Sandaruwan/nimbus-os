/** The files Slides reads and writes, told apart by their extensions. */
import type { FileEntry } from '@/system/fs';

import type { Deck } from '../../shared/model/types';

export type SaveKind = 'pptx' | 'potx' | 'ppsx';

export const SAVE_KINDS: { kind: SaveKind; label: string }[] = [
  { kind: 'pptx', label: 'PowerPoint Presentation (*.pptx)' },
  { kind: 'potx', label: 'PowerPoint Template (*.potx)' },
  { kind: 'ppsx', label: 'PowerPoint Show (*.ppsx)' },
];

export interface OpenedDeck {
  deck: Deck;
  /** What couldn't be kept in reading it, to tell the user. */
  warnings: string[];
}

/** The native format, which the app hands in so File doesn't import another feature. */
export interface DeckFormats {
  read: (bytes: Uint8Array) => Promise<OpenedDeck> | OpenedDeck;
  write: (deck: Deck, kind: SaveKind) => Promise<Uint8Array> | Uint8Array;
}

const extensionOf = (name: string): string => /\.([^./]+)$/.exec(name)?.[1]?.toLowerCase() ?? '';

export const isDeckFile = (name: string): boolean =>
  ['pptx', 'potx', 'ppsx'].includes(extensionOf(name));
export const isTemplate = (name: string): boolean => extensionOf(name) === 'potx';

export function saveKindOf(name: string): SaveKind | null {
  const extension = extensionOf(name);
  return extension === 'pptx' || extension === 'potx' || extension === 'ppsx' ? extension : null;
}

export function withExtension(name: string, kind: SaveKind): string {
  const bare = isDeckFile(name) ? name.replace(/\.[^./]+$/, '') : name;
  return `${bare}.${kind}`;
}

export const openable = (entry: FileEntry): boolean =>
  entry.type === 'directory' || isDeckFile(entry.name);
