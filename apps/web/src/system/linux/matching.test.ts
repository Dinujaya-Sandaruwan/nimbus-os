import { describe, expect, it } from 'vitest';

import type { DesktopEntry } from './desktop-entry';
import { matchApp, type PendingLaunch } from './matching';

function entry(id: string, exec: string, wmClass?: string): DesktopEntry {
  return { id, name: id, exec, terminal: false, keywords: [], categories: [], wmClass };
}

const ENTRIES = [
  entry('xterm', 'xterm'),
  entry('org.gnome.Calculator', 'gnome-calculator'),
  entry('mousepad', 'env GDK_BACKEND=x11 /usr/bin/mousepad'),
  entry('code', 'code-oss', 'Code'),
];

describe('matchApp', () => {
  it('matches the window class to an entry id, its last part, or its program', () => {
    const match = (klass: string, instance: string) =>
      matchApp({ class: klass, instance }, ENTRIES, [], 0);
    expect(match('XTerm', 'xterm')).toBe('linux:xterm');
    expect(match('Calculator', 'gnome-calculator')).toBe('linux:org.gnome.Calculator');
    expect(match('Mousepad', 'mousepad')).toBe('linux:mousepad');
    expect(match('Code', 'code')).toBe('linux:code');
  });

  it('credits unknown classes to a recent launch, once', () => {
    const pending: PendingLaunch[] = [{ appId: 'linux:game', at: 1000 }];
    expect(matchApp({ class: 'SDL_App', instance: 'x' }, ENTRIES, pending, 2000)).toBe(
      'linux:game',
    );
    expect(pending).toEqual([]);
    expect(matchApp({ class: 'SDL_App', instance: 'x' }, ENTRIES, pending, 3000)).toBe(
      'linux:wm:x',
    );
  });

  it('ignores launches that are too old, and consumes matched ones', () => {
    const pending: PendingLaunch[] = [
      { appId: 'linux:old', at: 0 },
      { appId: 'linux:xterm', at: 50_000 },
    ];
    expect(matchApp({ class: 'XTerm', instance: 'xterm' }, ENTRIES, pending, 60_000)).toBe(
      'linux:xterm',
    );
    expect(pending).toEqual([{ appId: 'linux:old', at: 0 }]);
    expect(matchApp({ class: '', instance: '' }, ENTRIES, pending, 60_000)).toBe('linux:wm:window');
    expect(pending).toEqual([]);
  });
});
