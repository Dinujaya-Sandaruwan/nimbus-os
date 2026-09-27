/** App Center's Education category. */
import { GraduationCap, Paintbrush, Turtle } from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('education');

export const EDUCATION: CatalogEntry[] = [
  app('tuxpaint', 'Tux Paint', 'Drawing for young artists', Paintbrush),
  app('gcompris-qt', 'GCompris', 'Over a hundred activities for children', GraduationCap),
  app('kturtle', 'KTurtle', 'Learn to program by steering a turtle', Turtle),
];
