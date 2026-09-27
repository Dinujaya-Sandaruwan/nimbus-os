import type { AppManifest } from '../types';
import { BlockDropIcon } from './blockdrop/BlockDropIcon';
import { MinesweeperIcon } from './minesweeper/MinesweeperIcon';
import { SnakeIcon } from './snake/SnakeIcon';

/** The games, all in the Launcher's Games folder. */
export const GAMES: AppManifest[] = (
  [
    {
      id: 'snake',
      name: 'Snake',
      icon: SnakeIcon,
      description: 'Grow the snake by eating apples',
      keywords: ['game', 'arcade', 'classic', 'nokia', 'worm'],
      load: () => import('./snake/SnakeApp'),
      window: { width: 620, height: 540, minWidth: 360, minHeight: 320, titlebar: 'overlay' },
    },
    {
      id: 'minesweeper',
      name: 'Minesweeper',
      icon: MinesweeperIcon,
      description: 'Clear the minefield using the numbers as clues',
      keywords: ['game', 'puzzle', 'classic', 'mines', 'logic', 'flags'],
      load: () => import('./minesweeper/MinesweeperApp'),
      window: { width: 840, height: 560, minWidth: 480, minHeight: 380, titlebar: 'overlay' },
    },
    {
      id: 'blockdrop',
      name: 'Block Drop',
      icon: BlockDropIcon,
      description: 'Fit falling pieces together to clear rows',
      keywords: ['game', 'puzzle', 'blocks', 'falling', 'classic', 'lines', 'arcade'],
      load: () => import('./blockdrop/BlockDropApp'),
      window: { width: 600, height: 690, minWidth: 380, minHeight: 460, titlebar: 'overlay' },
    },
  ] satisfies Omit<AppManifest, 'group'>[]
).map((game) => ({ ...game, group: 'Games' }));
