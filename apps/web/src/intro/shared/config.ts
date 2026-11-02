/**
 * Room settings. The portfolio URL comes from a Vite env variable
 * (`VITE_DEVELOPER_URL`) so a deploy can point it elsewhere without a code
 * change.
 */

const env = import.meta.env;

function readUrl(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback;
}

export const config = {
  /** The lightweight portfolio the notice links to. */
  developerUrl: readUrl(env.VITE_DEVELOPER_URL, 'https://github.com/'),
  /** How long the curtain takes to fade in over the end of the camera's flight, and to lift off the desktop. */
  curtainDownMs: 450,
  curtainFadeMs: 350,
} as const;
