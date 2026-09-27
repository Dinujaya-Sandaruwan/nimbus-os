/** The capsules that fall from broken bricks, and what catching one does. */

export type PowerType = 'wide' | 'multi' | 'slow' | 'laser' | 'catch' | 'life';

export interface PowerStyle {
  label: string;
  letter: string;
  color: string;
  dark: string;
  /** Seconds it lasts; 0 for one that acts at once. */
  duration: number;
  /** How often it drops, relative to the others. */
  weight: number;
}

export const POWERS: Record<PowerType, PowerStyle> = {
  wide: {
    label: 'Wide',
    letter: 'W',
    color: '#4a9dff',
    dark: '#123f8a',
    duration: 18,
    weight: 22,
  },
  multi: {
    label: 'Multi-ball',
    letter: 'M',
    color: '#c46bff',
    dark: '#4d1a80',
    duration: 0,
    weight: 20,
  },
  slow: {
    label: 'Slow',
    letter: 'S',
    color: '#ffb23e',
    dark: '#8a4a00',
    duration: 12,
    weight: 18,
  },
  laser: {
    label: 'Laser',
    letter: 'L',
    color: '#ff4d4d',
    dark: '#7d0f0f',
    duration: 12,
    weight: 15,
  },
  catch: {
    label: 'Catch',
    letter: 'C',
    color: '#45d86a',
    dark: '#0f6b2a',
    duration: 15,
    weight: 15,
  },
  life: {
    label: 'Extra Life',
    letter: '+',
    color: '#ff7ab8',
    dark: '#8a1850',
    duration: 0,
    weight: 5,
  },
};

export const POWER_TYPES = Object.keys(POWERS) as PowerType[];

/** The powers that run on a clock, in the order their timers show. */
export const TIMED: PowerType[] = POWER_TYPES.filter((type) => POWERS[type].duration > 0);

/** A random power, weighted; no extra lives once there are plenty. */
export function randomPower(lives: number): PowerType {
  const types = lives >= 6 ? POWER_TYPES.filter((type) => type !== 'life') : POWER_TYPES;
  let roll = Math.random() * types.reduce((sum, type) => sum + POWERS[type].weight, 0);
  for (const type of types) {
    roll -= POWERS[type].weight;
    if (roll <= 0) return type;
  }
  return 'wide';
}
