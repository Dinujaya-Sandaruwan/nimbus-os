/** App Center's Editors category. */
import { PenLine } from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('editors');

export const EDITORS: CatalogEntry[] = [
  app('vim', 'Vim', 'The ubiquitous modal editor', PenLine),
  app('neovim', 'Neovim', 'Vim, refactored and extensible', PenLine, 'nvim'),
  app('nano', 'nano', 'A simple editor for beginners', PenLine),
  app('micro', 'micro', 'A modern terminal editor', PenLine),
  app('helix', 'Helix', 'A post-modern modal editor', PenLine, 'hx'),
];
