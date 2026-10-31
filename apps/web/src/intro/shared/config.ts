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
  /** How long the black screen takes to lift once the desktop is underneath. */
  curtainFadeMs: 750,
} as const;
