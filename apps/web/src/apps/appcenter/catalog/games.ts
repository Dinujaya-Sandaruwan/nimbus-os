/** App Center's Games category. */
import { Bomb, Gamepad2, Sparkles, SquareTerminal } from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('games');

export const GAMES: CatalogEntry[] = [
  app('nethack', 'NetHack', 'The classic dungeon adventure', Gamepad2),
  app('cmatrix', 'CMatrix', 'Falling green characters', SquareTerminal),
  app('figlet', 'FIGlet', 'Big letters from ordinary text', Sparkles, 'figlet Nimbus'),
  app('fortune', 'fortune', 'A random saying', Sparkles),
  app('sl', 'sl', 'A steam locomotive for typos', SquareTerminal),
  app('gnome-mines', 'Mines', 'Clear the minefield without a bang', Bomb),
];
