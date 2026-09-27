/** App Center's Education category. */
import { GraduationCap, Paintbrush } from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('education');

export const EDUCATION: CatalogEntry[] = [
  app('tuxpaint', 'Tux Paint', 'Drawing for young artists', Paintbrush),
  app('gcompris-qt', 'GCompris', 'Over a hundred activities for children', GraduationCap),
];
