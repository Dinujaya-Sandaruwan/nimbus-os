/** App Center's Graphics & Photos category. */
import { ImageIcon } from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('graphics');

export const GRAPHICS: CatalogEntry[] = [
  app('gimp', 'GIMP', 'Retouch photos and edit images', ImageIcon),
];
