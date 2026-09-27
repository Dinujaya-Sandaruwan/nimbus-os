/** App Center's Education category. */
import { Paintbrush } from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('education');

export const EDUCATION: CatalogEntry[] = [
  app('tuxpaint', 'Tux Paint', 'Drawing for young artists', Paintbrush),
];
