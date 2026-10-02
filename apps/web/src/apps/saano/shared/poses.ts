/** Saano's poses: the same cut-out figure, 418 × 520, in each one. */
import base from './assets/base.webp';
import face from './assets/face.webp';
import happy from './assets/happy.webp';
import oops from './assets/oops.webp';
import play from './assets/play.webp';
import shock from './assets/shock.webp';
import talk from './assets/talk.webp';
import think from './assets/think.webp';
import wave from './assets/wave.webp';

export const POSES = { base, talk, play, happy, oops, think, wave, shock } as const;

export type Pose = keyof typeof POSES;

/** The pictures' size, for their aspect ratio. */
export const POSE_WIDTH = 418;
export const POSE_HEIGHT = 520;

/** His face, for the app icon. */
export const FACE = face;
