/**
 * Remembers covers taken out of files, so a book is only downloaded for its
 * cover once. A book that has no cover is remembered too. Keys hold the file's
 * modified time and size, so a changed file is looked at again.
 */
const DATABASE = 'nimbus-book-covers';
const STORE = 'covers';

interface Stored {
  bytes: ArrayBuffer | null;
  type: string;
}

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open the cover cache'));
  });
  return opening;
}

/** A blob or null for what's remembered, undefined for what isn't. Never throws. */
export async function readCachedCover(key: string): Promise<Blob | null | undefined> {
  try {
    const db = await open();
    const stored = await new Promise<Stored | undefined>((resolve, reject) => {
      const request = db.transaction(STORE).objectStore(STORE).get(key);
      request.onsuccess = () => resolve(request.result as Stored | undefined);
      request.onerror = () => reject(request.error ?? new Error('Could not read a cover'));
    });
    if (!stored) return undefined;
    return stored.bytes ? new Blob([stored.bytes], { type: stored.type }) : null;
  } catch {
    return undefined;
  }
}

/** Best effort: without storage, covers are just looked for again next time. */
export async function writeCachedCover(key: string, cover: Blob | null): Promise<void> {
  try {
    const value: Stored = cover
      ? { bytes: await cover.arrayBuffer(), type: cover.type }
      : { bytes: null, type: '' };
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      transaction.objectStore(STORE).put(value, key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Could not save a cover'));
    });
  } catch {
    // Quota, private window: nothing to do.
  }
}
