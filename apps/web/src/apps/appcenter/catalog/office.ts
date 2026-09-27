/** App Center's Productivity category. */
import { Briefcase } from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('office');

export const OFFICE: CatalogEntry[] = [
  app('libreoffice', 'LibreOffice', 'The complete office suite', Briefcase),
];
