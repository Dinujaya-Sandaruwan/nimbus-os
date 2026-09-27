/** App Center's Games category. */
import {
  Blocks,
  Bomb,
  Bot,
  Castle,
  Circle,
  CircleDot,
  Club,
  Coins,
  Crown,
  Diamond,
  Flag,
  Gamepad2,
  Ghost,
  Grid2x2,
  Grid3x3,
  Lightbulb,
  Puzzle,
  Spade,
  Sparkles,
  SquareTerminal,
} from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('games');

export const GAMES: CatalogEntry[] = [
  app('nethack', 'NetHack', 'The classic dungeon adventure', Gamepad2),
  app('cmatrix', 'CMatrix', 'Falling green characters', SquareTerminal),
  app('figlet', 'FIGlet', 'Big letters from ordinary text', Sparkles, 'figlet Nimbus'),
  app('fortune', 'fortune', 'A random saying', Sparkles),
  app('sl', 'sl', 'A steam locomotive for typos', SquareTerminal),
  app('gnome-mines', 'Mines', 'Clear the minefield without a bang', Bomb),
  app('gnome-sudoku', 'Sudoku', 'Fill the grid, one number at a time', Grid3x3),
  app('aisleriot', 'AisleRiot Solitaire', 'Over eighty solitaire card games', Spade),
  app('gnome-chess', 'Chess', 'Play chess against the computer', Crown),
  app('lightsoff', 'Lights Off', 'Switch every light off to win', Lightbulb),
  app('gnome-2048', '2048', 'Slide and merge tiles to reach 2048', Grid2x2),
  app('gnome-taquin', 'Taquin', 'Slide the tiles back into order', Puzzle),
  app('kpat', 'KPatience', 'Klondike, Spider, FreeCell and more', Club),
  app('knights', 'Knights', 'Chess with a friendly face', Castle),
  app('kblocks', 'KBlocks', 'The classic falling blocks game', Blocks),
  app('kbounce', 'KBounce', 'Fence in the bouncing balls', CircleDot),
  app('kdiamond', 'KDiamond', 'Line up three jewels in a row', Diamond),
  app('kgoldrunner', 'KGoldrunner', 'Grab the gold and dodge the guards', Coins),
  app('klines', 'Kolor Lines', 'Line up five balls of one colour', Circle),
  app('granatier', 'Granatier', 'Blow up your friends in the arena', Bomb),
  app('killbots', 'Killbots', 'Outwit a room full of robots', Bot),
  app('kapman', 'Kapman', 'Eat the dots and flee the ghosts', Ghost),
  app('kolf', 'Kolf', 'Miniature golf on your desktop', Flag),
];
