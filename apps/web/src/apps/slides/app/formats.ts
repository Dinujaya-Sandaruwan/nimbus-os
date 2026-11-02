/** The native format, handed to File so it needn't import another feature. */
import type { DeckFormats } from '../features/file/formats';
import { readPptx } from '../features/pptx/read';
import { writePptx } from '../features/pptx/write';

export const FORMATS: DeckFormats = { read: readPptx, write: writePptx };
