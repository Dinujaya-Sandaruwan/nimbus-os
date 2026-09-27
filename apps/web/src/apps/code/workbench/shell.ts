/** Starting programs other than the login shell in a machine terminal. */
import type { IShellLaunchConfig } from '@codingame/monaco-vscode-api/vscode/vs/platform/terminal/common/terminal';

export const SHELL = '/bin/sh';

/** Printed just before a command starts; everything up to it is hidden. */
const MARKER = '\x1e\x1e';

export const SIGNALS: Record<string, number> = { SIGHUP: 1, SIGINT: 2, SIGKILL: 9, SIGTERM: 15 };

/** Quotes a word for the shell. */
export function quote(word: string): string {
  return /^[\w@%+=:,./-]+$/.test(word) ? word : `'${word.replaceAll("'", `'\\''`)}'`;
}

/**
 * The line typed into a login shell to replace it with the program VS Code
 * asked for (a task's shell, say), or null to keep the shell itself.
 */
export function launchLine(config: IShellLaunchConfig): string | null {
  const args = typeof config.args === 'string' ? [config.args] : (config.args ?? []);
  if (!config.executable || (config.executable === SHELL && args.length === 0)) return null;
  const env = Object.entries(config.env ?? {})
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    .map(([name, value]) => `export ${name}=${quote(value)}; `)
    .join('');
  // The marker is written as escapes, so the echoed line never contains it.
  const marker = "printf '\\036\\036'; ";
  return ` ${env}${marker}exec ${[config.executable, ...args].map(quote).join(' ')}\n`;
}

/**
 * Hides a shell's output until the marker, for a shell that is about to
 * be replaced: its greeting, prompt and the echoed launch line.
 */
export function untilMarker(): (text: string) => string {
  let seen = '';
  let found = false;
  return (text) => {
    if (found) return text;
    seen += text;
    const at = seen.indexOf(MARKER);
    if (at < 0) return '';
    found = true;
    return seen.slice(at + MARKER.length);
  };
}
