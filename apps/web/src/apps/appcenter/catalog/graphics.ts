/** App Center's Graphics & Photos category. */
import {
  Aperture,
  Brush,
  Eye,
  FileImage,
  Highlighter,
  ImageIcon,
  Images,
  Newspaper,
  NotebookPen,
  PaintBucket,
  Palette,
  PencilLine,
  PenTool,
  Pipette,
  SwatchBook,
  Type,
  ZoomIn,
} from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('graphics');

export const GRAPHICS: CatalogEntry[] = [
  app('gimp', 'GIMP', 'Retouch photos and edit images', ImageIcon),
  app('inkscape', 'Inkscape', 'Professional vector illustration', PenTool),
  app('krita', 'Krita', 'Digital painting for artists', Brush),
  app('mypaint', 'MyPaint', 'A paper-like canvas for sketching', Brush),
  app('kolourpaint', 'KolourPaint', 'A simple, friendly paint program', PaintBucket),
  app('drawing', 'Drawing', 'Quick sketches and simple edits', PencilLine),
  app('rnote', 'Rnote', 'Sketch and take handwritten notes', NotebookPen),
  app('xournalpp', 'Xournal++', 'Handwriting and PDF annotation', Highlighter),
  app('scribus', 'Scribus', 'Desktop publishing for print', Newspaper),
  app('fontforge-gui', 'FontForge', 'Design your own fonts', Type, 'fontforge'),
  app('rawtherapee', 'RawTherapee', 'Develop camera raw photos', Aperture),
  app('shotwell', 'Shotwell', 'Organise your photo library', Images),
  app('gthumb', 'gThumb', 'Browse, tweak and share photos', Images),
  app('geeqie', 'Geeqie', 'Image manager for photographers', Images),
  app('gwenview', 'Gwenview', 'Fast image viewer with simple edits', ImageIcon),
  app('eog', 'Eye of GNOME', 'Look at your pictures', Eye),
  app('loupe', 'Loupe', 'A modern, touch-friendly image viewer', ZoomIn),
  app('ristretto', 'Ristretto', 'A quick image viewer', ImageIcon),
  app('nomacs', 'nomacs', 'Image viewer with thumbnails and notes', FileImage),
  app('qimgv', 'qimgv', 'Quick image viewer with video support', FileImage),
  app('feh', 'feh', 'A no-nonsense image viewer', ImageIcon),
  app('nsxiv', 'nsxiv', 'Keyboard-driven image viewer', ImageIcon),
  app('imv', 'imv', 'Minimal image viewer', ImageIcon),
  app('gpick', 'Gpick', 'Pick colours from anywhere on screen', Pipette),
  app('gcolor3', 'Gcolor3', 'A simple colour chooser', Palette),
  app('kcolorchooser', 'KColorChooser', 'Mix and pick colours', SwatchBook),
];
