/** App Center's Graphics & Photos category. */
import { ImageIcon, PenTool } from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('graphics');

export const GRAPHICS: CatalogEntry[] = [
  app('gimp', 'GIMP', 'Retouch photos and edit images', ImageIcon),
  app('inkscape', 'Inkscape', 'Professional vector illustration', PenTool),
];
