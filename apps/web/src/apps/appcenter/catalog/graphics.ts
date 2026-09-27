/** App Center's Graphics & Photos category. */
import { Brush, ImageIcon, PaintBucket, PencilLine, PenTool } from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('graphics');

export const GRAPHICS: CatalogEntry[] = [
  app('gimp', 'GIMP', 'Retouch photos and edit images', ImageIcon),
  app('inkscape', 'Inkscape', 'Professional vector illustration', PenTool),
  app('krita', 'Krita', 'Digital painting for artists', Brush),
  app('mypaint', 'MyPaint', 'A paper-like canvas for sketching', Brush),
  app('kolourpaint', 'KolourPaint', 'A simple, friendly paint program', PaintBucket),
  app('drawing', 'Drawing', 'Quick sketches and simple edits', PencilLine),
];
