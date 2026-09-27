/**
 * How each level plays: speeds, how long the chasers stay frightened, when
 * they scatter and chase, and which fruit turns up. The numbers follow the
 * arcade tradition of the genre: every level a little faster and a little
 * less forgiving.
 */

/** Tiles per second at full speed. */
export const BASE_SPEED = 9;

export interface LevelSpec {
  /** Fractions of BASE_SPEED. */
  hero: number;
  heroFright: number;
  chaser: number;
  chaserFright: number;
  tunnel: number;
  /** Seconds the chasers stay frightened, and flashes at the end of it. */
  frightTime: number;
  flashes: number;
  /** Pellets left when the leader speeds up, and again. */
  hurry: [number, number];
  /** Alternating scatter and chase phases, in seconds; chase lasts after. */
  modes: number[];
  /** Pellets eaten before each of the pen's chasers may leave. */
  release: [number, number, number];
  /** Seconds without a pellet eaten before a chaser leaves anyway. */
  idleRelease: number;
  fruit: number;
}

const FRIGHT = [6, 5, 4, 3, 2, 5, 2, 2, 1, 5, 2, 1, 1, 3, 1, 1, 0, 1];
const FLASHES = [5, 5, 5, 5, 5, 5, 5, 5, 3, 5, 5, 3, 3, 5, 3, 3, 0, 3];
const HURRY = [20, 30, 40, 40, 40, 50, 50, 50, 60, 60, 60, 80, 80, 80, 100, 100, 100, 100, 120];
const FRUIT_BY_LEVEL = [0, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7];

export function levelSpec(level: number): LevelSpec {
  const i = level - 1;
  const early = level === 1;
  const mid = level >= 2 && level <= 4;
  const hurry = HURRY[Math.min(i, HURRY.length - 1)] ?? 120;
  return {
    hero: early ? 0.8 : mid ? 0.9 : level <= 20 ? 1 : 0.9,
    heroFright: early ? 0.9 : mid ? 0.95 : 1,
    chaser: early ? 0.75 : mid ? 0.85 : 0.95,
    chaserFright: early ? 0.5 : mid ? 0.55 : 0.6,
    tunnel: early ? 0.4 : mid ? 0.45 : 0.5,
    frightTime: FRIGHT[i] ?? 0,
    flashes: FLASHES[i] ?? 0,
    hurry: [hurry, hurry / 2],
    modes: early
      ? [7, 20, 7, 20, 5, 20, 5]
      : mid
        ? [7, 20, 7, 20, 5, 1033, 1 / 60]
        : [5, 20, 5, 20, 5, 1037, 1 / 60],
    release: early ? [0, 30, 60] : level === 2 ? [0, 0, 50] : [0, 0, 0],
    idleRelease: level >= 5 ? 3 : 4,
    fruit: FRUIT_BY_LEVEL[Math.min(i, FRUIT_BY_LEVEL.length - 1)] ?? 7,
  };
}

/** After a life is lost, chasers leave on these counts of a shared tally. */
export const RETRY_RELEASE: [number, number, number] = [7, 17, 32];

export interface FruitKind {
  name: string;
  points: number;
}

export const FRUITS: readonly FruitKind[] = [
  { name: 'Grapes', points: 100 },
  { name: 'Lemon', points: 300 },
  { name: 'Watermelon', points: 500 },
  { name: 'Peach', points: 700 },
  { name: 'Pear', points: 1000 },
  { name: 'Pineapple', points: 2000 },
  { name: 'Comet', points: 3000 },
  { name: 'Crystal', points: 5000 },
];

/** Pellets eaten when the fruit appears, and seconds it stays. */
export const FRUIT_AT = [70, 170];
export const FRUIT_TIME = 9.5;

export type Personality = 'hunter' | 'ambusher' | 'trickster' | 'wanderer';

export interface ChaserKind {
  name: string;
  personality: Personality;
  color: string;
  /** Darker shade for the outline and the skirt's shadow. */
  shade: string;
  /** The corner it heads for when scattering (may be off the maze). */
  corner: [number, number];
}

/** The four chasers, in the order they leave the pen. */
export const CHASERS: readonly ChaserKind[] = [
  { name: 'Ember', personality: 'hunter', color: '#ff4a5a', shade: '#9e1224', corner: [25, -3] },
  { name: 'Plum', personality: 'ambusher', color: '#c77dff', shade: '#5f1f9e', corner: [2, -3] },
  { name: 'Mint', personality: 'trickster', color: '#3ff0b0', shade: '#0f7a57', corner: [27, 31] },
  { name: 'Sunny', personality: 'wanderer', color: '#ffb638', shade: '#9e5d00', corner: [0, 31] },
];

/** Points for each chaser eaten on one power pellet. */
export const CHASER_POINTS = [200, 400, 800, 1600];
export const PELLET_POINTS = 10;
export const POWER_POINTS = 50;
export const EXTRA_LIFE_AT = 10000;
export const START_LIVES = 3;
