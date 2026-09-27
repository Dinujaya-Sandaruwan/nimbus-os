/** App Center's Science & Math category. */
import { Calculator, FlaskConical, LineChart, Sigma } from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('science');

export const SCIENCE: CatalogEntry[] = [
  app('bc', 'bc', 'Arbitrary precision calculator', Calculator),
  app('gnuplot', 'gnuplot', 'Plot functions and data', LineChart),
  app('octave', 'GNU Octave', 'Numerical computing language', FlaskConical),
  app('maxima', 'Maxima', 'Computer algebra system', Calculator),
  app('kalgebra', 'KAlgebra', 'A graphing calculator', LineChart),
  app('kmplot', 'KmPlot', 'Plot mathematical functions', LineChart),
  app('cantor', 'Cantor', 'Worksheets for mathematical software', Sigma),
  app('qalculate-qt', 'Qalculate! (Qt)', 'Unit-aware calculator for Qt desktops', Calculator),
];
