/** The native format, as File reads and writes it. */
import type { DeckFormats } from '../features/file/formats';

export const FORMATS: DeckFormats = {
  read: () => {
    throw new Error('Not yet.');
  },
  write: () => {
    throw new Error('Not yet.');
  },
};
