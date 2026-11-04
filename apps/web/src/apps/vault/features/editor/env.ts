import { Facet, StateEffect } from '@codemirror/state';

import type { BlockDrawer } from '../../shared/blockDrawer';
import type { VaultIndex } from '../../shared/data/VaultIndex';
import type { NotePreviews } from '../../shared/preview';
import type { VaultIo, VaultNavigator } from '../../shared/types';

/** What the editor's widgets need from the rest of Vault. */
export interface EditorEnv {
  rel: string;
  root: string;
  io: Pick<VaultIo, 'read'> & Partial<Pick<VaultIo, 'stat' | 'streamUrl'>>;
  index: Pick<VaultIndex, 'subscribe' | 'textOf' | 'getSnapshot'>;
  nav: VaultNavigator;
  /** The path a link's target leads to, if any. */
  resolve: (target: string) => string | null;
  /** Whether the note list is known, so a link that resolves to nothing really is missing. */
  listed: boolean;
  notes: readonly string[];
  /** Whatever draws a note's preview for a link the pointer rests on. */
  previews: NotePreviews | null;
  /** Whatever draws callouts, raw HTML and properties as the reader does. */
  draw: BlockDrawer | null;
  /** The text after the user changed it. */
  onChange: (text: string) => void;
  onSourceChange: (source: boolean) => void;
}

export interface EnvRef {
  current: EditorEnv | null;
}

/**
 * Held by reference: a tab's editor state outlives the view it was made for,
 * and its links must read the current note list, not the one it started with.
 */
export const editorEnv = Facet.define<EnvRef, EnvRef>({
  combine: (values) => values[0] ?? { current: null },
});

/** The note list or an embedded note changed, so whatever was drawn from them is stale. */
export const refreshPreview = StateEffect.define();
