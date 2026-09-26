import { describe, expect, it } from 'vitest';

import { parseDesktopEntry, programOf, stripFieldCodes } from './desktop-entry';

const XTERM = `[Desktop Entry]
Name=XTerm
Name[de]=XTerm-Terminal
GenericName=Terminal
Comment=standard terminal emulator for the X window system
Exec=xterm
Terminal=false
Type=Application
Icon=xterm-color_48x48
Categories=System;TerminalEmulator;
Keywords=shell;prompt;command;commandline;cmd;

[Desktop Action New]
Name=New Window
Exec=xterm -e sh
`;

describe('parseDesktopEntry', () => {
  it('reads what the Launcher needs from the main group', () => {
    expect(parseDesktopEntry('xterm', XTERM)).toEqual({
      id: 'xterm',
      name: 'XTerm',
      genericName: 'Terminal',
      comment: 'standard terminal emulator for the X window system',
      exec: 'xterm',
      icon: 'xterm-color_48x48',
      terminal: false,
      keywords: ['shell', 'prompt', 'command', 'commandline', 'cmd'],
      categories: ['System', 'TerminalEmulator'],
      wmClass: undefined,
      path: undefined,
    });
  });

  it('skips entries that are not listed apps', () => {
    const entry = (extra: string) =>
      parseDesktopEntry('app', `[Desktop Entry]\nName=App\nExec=app\n${extra}`);
    expect(entry('')).not.toBeNull();
    expect(entry('NoDisplay=true')).toBeNull();
    expect(entry('Hidden=true')).toBeNull();
    expect(entry('Type=Link')).toBeNull();
    expect(entry('OnlyShowIn=GNOME;')).toBeNull();
    expect(parseDesktopEntry('app', '[Desktop Entry]\nName=App\n')).toBeNull();
  });

  it('unescapes values and keeps terminal programs', () => {
    const entry = parseDesktopEntry(
      'htop',
      '[Desktop Entry]\nName=Htop\\sviewer\nExec=htop %F\nTerminal=true\nKeywords=a\\;b;c\n',
    );
    expect(entry?.name).toBe('Htop viewer');
    expect(entry?.exec).toBe('htop');
    expect(entry?.terminal).toBe(true);
    expect(entry?.keywords).toEqual(['a;b', 'c']);
  });
});

describe('stripFieldCodes', () => {
  it('removes field codes and keeps literal percent signs', () => {
    expect(stripFieldCodes('gimp-2.10 %U')).toBe('gimp-2.10');
    expect(stripFieldCodes('app --size=50%% %f --x')).toBe('app --size=50% --x');
  });
});

describe('programOf', () => {
  it('finds the program behind paths and env', () => {
    expect(programOf('/usr/bin/xterm -ls')).toBe('xterm');
    expect(programOf('env LANG=C GDK_BACKEND=x11 mousepad')).toBe('mousepad');
    expect(programOf('"/opt/My App/app" --flag')).toBe('app');
  });
});
