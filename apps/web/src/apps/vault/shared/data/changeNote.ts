import { decodeNote, encodeNote } from '../decode';
import type { VaultIo } from '../types';

import type { DocumentStore } from './DocumentStore';
import type { VaultIndex } from './VaultIndex';

export interface NoteVault {
  root: string;
  io: VaultIo;
  index: VaultIndex;
  store: DocumentStore;
}

/**
 * Changes a note that may not be the one in front: through the store if it's open,
 * so its editor and saving stay in step, otherwise on disk. Says whether it changed,
 * or with `write` off, whether it would have.
 */
export async function changeNote(
  { root, io, index, store }: NoteVault,
  rel: string,
  change: (text: string) => string,
  write = true,
): Promise<boolean> {
  const open = store.get(rel);
  if (open.status === 'ready') {
    const text = change(open.text);
    if (text === open.text) return false;
    if (!write) return true;
    store.edit(rel, text);
    if (!(await store.save(rel))) throw new Error('Not saved');
    return true;
  }
  const path = `${root}/${rel}`;
  const decoded = decodeNote(await io.read(path));
  // Not valid UTF-8: it can't be written back without losing bytes.
  if (!decoded) return false;
  const text = change(decoded.text);
  if (text === decoded.text) return false;
  if (!write) return true;
  await io.write(path, encodeNote(text, decoded));
  const entry = await io.stat(path);
  if (entry) index.ingest(rel, text, entry);
  return true;
}
