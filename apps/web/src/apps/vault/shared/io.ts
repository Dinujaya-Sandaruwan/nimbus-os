/** The vault's way into the real filesystem. */
import { fs, fsEvents } from '@/system/fs';

import type { VaultIo } from './types';

export const realIo: VaultIo = {
  stat: (path) => fs.stat(path),
  list: (path) => fs.list(path),
  read: (path) => fs.read(path),
  streamUrl: (path) => fs.streamUrl(path),
  write: (path, data) => fs.write(path, data),
  onChange: (listener) => fsEvents.on('change', listener),
};
