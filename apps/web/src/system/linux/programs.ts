/**
 * Starting installed Linux programs from their desktop entries. Terminal
 * programs open in the Terminal app; the rest run under X, and their
 * windows turn up as Nimbus windows once they open (see session.ts).
 */
import { notify } from '@/stores/notifications';
import { useSessionStore } from '@/stores/session';
import { fs } from '@/system/fs';
import { launchApp, launched } from '@/system/launch';
import { machine } from '@/system/vm/machine';

import { programOf, type DesktopEntry } from './desktop-entry';
import { appIdFor } from './matching';
import { ensureRunning, expectWindow, refreshGl } from './session';
import { useLinuxStore } from './store';

function quote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function failed(entry: DesktopEntry, reason: string): void {
  launched(appIdFor(entry));
  notify({ appId: appIdFor(entry), title: `${entry.name} could not open`, body: reason });
}

export async function launchEntry(entry: DesktopEntry): Promise<void> {
  const appId = appIdFor(entry);
  if (entry.terminal) {
    launched(appId);
    launchApp('terminal', { command: entry.exec, path: entry.path });
    return;
  }
  await refreshGl();
  if (!(await ensureRunning())) {
    failed(entry, useLinuxStore.getState().error ?? 'Linux apps could not start.');
    return;
  }
  expectWindow(appId);
  const program = programOf(entry.exec);
  // The program outlives this command, in a session of its own.
  const command =
    `command -v ${quote(program)} >/dev/null || { echo "${program} is not installed" >&2; exit 127; }; ` +
    `DISPLAY=:0 XENVIRONMENT=/etc/X11/Xresources setsid sh -c ${quote(`exec ${entry.exec}`)} ` +
    '</dev/null >/dev/null 2>&1 &';
  const result = await machine.agent
    .exec(command, { user: useSessionStore.getState().user, cwd: entry.path ?? fs.home() })
    .catch((error: unknown) => ({ code: 1, stdout: '', stderr: String(error) }));
  if (result.code !== 0)
    failed(entry, result.stderr.trim() || `It exited with code ${result.code}.`);
}
