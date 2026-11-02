import type { BotFactory } from '@/apps/games/engine';

/** The games Saano can play, by app id, each loading his bot for it. */
export const BOTS: Record<string, () => Promise<BotFactory>> = {
  snake: () => import('@/apps/games/snake/bot').then((m) => m.bot),
  minesweeper: () => import('@/apps/games/minesweeper/bot').then((m) => m.bot),
  blockdrop: () => import('@/apps/games/blockdrop/bot').then((m) => m.bot),
  asteroids: () => import('@/apps/games/asteroids/bot').then((m) => m.bot),
  solitaire: () => import('@/apps/games/solitaire/bot').then((m) => m.bot),
  invaders: () => import('@/apps/games/invaders/bot').then((m) => m.bot),
  brickbreaker: () => import('@/apps/games/brickbreaker/bot').then((m) => m.bot),
  mazechase: () => import('@/apps/games/mazechase/bot').then((m) => m.bot),
  platformer: () => import('@/apps/games/platformer/bot').then((m) => m.bot),
  pinball: () => import('@/apps/games/pinball/bot').then((m) => m.bot),
};
