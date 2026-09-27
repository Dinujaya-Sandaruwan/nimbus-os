import type { AppManifest } from '../types';
import { AsteroidsIcon } from './asteroids/AsteroidsIcon';
import { BlockDropIcon } from './blockdrop/BlockDropIcon';
import { BrickBreakerIcon } from './brickbreaker/BrickBreakerIcon';
import { InvadersIcon } from './invaders/InvadersIcon';
import { MazeChaseIcon } from './mazechase/MazeChaseIcon';
import { MinesweeperIcon } from './minesweeper/MinesweeperIcon';
import { PinballIcon } from './pinball/PinballIcon';
import { PlatformerIcon } from './platformer/PlatformerIcon';
import { SnakeIcon } from './snake/SnakeIcon';
import { SolitaireIcon } from './solitaire/SolitaireIcon';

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
    {
      id: 'asteroids',
      name: 'Space Rocks',
      icon: AsteroidsIcon,
      description: 'Blast drifting space rocks and dodge flying saucers',
      keywords: ['game', 'arcade', 'classic', 'asteroids', 'space', 'shooter', 'vector'],
      load: () => import('./asteroids/AsteroidsApp'),
      window: { width: 844, height: 708, minWidth: 420, minHeight: 360, titlebar: 'overlay' },
    },
    {
      id: 'solitaire',
      name: 'Solitaire',
      icon: SolitaireIcon,
      description: 'Klondike patience: build the foundations from ace to king',
      keywords: ['game', 'cards', 'klondike', 'patience', 'classic'],
      load: () => import('./solitaire/SolitaireApp'),
      window: { width: 720, height: 620, minWidth: 420, minHeight: 360, titlebar: 'overlay' },
    },
    {
      id: 'brickbreaker',
      name: 'Brick Breaker',
      icon: BrickBreakerIcon,
      description: 'Smash every brick with the ball and paddle',
      keywords: ['game', 'arcade', 'classic', 'breakout', 'bricks', 'paddle', 'ball'],
      load: () => import('./brickbreaker/BrickBreakerApp'),
      window: { width: 660, height: 650, minWidth: 360, minHeight: 360, titlebar: 'overlay' },
    },
    {
      id: 'invaders',
      name: 'Invaders',
      icon: InvadersIcon,
      description: 'Hold off the marching alien invasion',
      keywords: ['game', 'arcade', 'classic', 'shooter', 'space', 'aliens'],
      load: () => import('./invaders/InvadersApp'),
      window: { width: 560, height: 670, minWidth: 300, minHeight: 360, titlebar: 'overlay' },
    },
    {
      id: 'mazechase',
      name: 'Maze Muncher',
      icon: MazeChaseIcon,
      description: 'Eat every pellet in the maze before the chasers catch you',
      keywords: ['game', 'arcade', 'classic', 'maze', 'pellets', 'ghosts', 'chase', 'retro'],
      load: () => import('./mazechase/MazeChaseApp'),
      window: { width: 500, height: 604, minWidth: 320, minHeight: 400, titlebar: 'overlay' },
    },
    {
      id: 'platformer',
      name: 'Cloud Hopper',
      icon: PlatformerIcon,
      description: 'Run and jump through four worlds',
      keywords: ['game', 'platformer', 'jump', 'retro', 'arcade', 'side-scroller'],
      load: () => import('./platformer/PlatformerApp'),
      window: { width: 800, height: 530, minWidth: 420, minHeight: 320, titlebar: 'overlay' },
    },
    {
      id: 'pinball',
      name: 'Space Pinball',
      icon: PinballIcon,
      description: 'Rise from Cadet to Admiral on a space-themed pinball table',
      keywords: ['game', 'pinball', 'arcade', 'space', 'flipper'],
      load: () => import('./pinball/PinballApp'),
      window: { width: 400, height: 780, minWidth: 280, minHeight: 480, titlebar: 'overlay' },
    },
  ] satisfies Omit<AppManifest, 'group'>[]
).map((game) => ({ ...game, group: 'Games' }));
