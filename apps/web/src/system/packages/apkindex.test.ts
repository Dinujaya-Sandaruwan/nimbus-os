import { describe, expect, it } from 'vitest';

import { compareVersions, packageDependencies, parseApkDatabase, parseWorld } from './apkindex';

const INDEX = `R:v3.22.1-68-g1a2b3c4 [https://dl-cdn.alpinelinux.org/alpine/v3.22/main]

C:Q1abc=
P:htop
V:3.4.1-r0
A:x86
S:180000
I:450000
T:Interactive process viewer
U:https://htop.dev
L:GPL-2.0-only
o:htop
m:Someone <someone@example.org>
t:1740000000
D:so:libc.musl-x86.so.1 so:libncursesw.so.6 ncurses-terminfo-base>=6.5 !htop-legacy /bin/sh
p:cmd:htop=3.4.1-r0

C:Q1def=
P:jq
V:1.8.0-r0
A:x86
S:1000
I:2000
T:A lightweight JSON processor
`;

describe('parseApkDatabase', () => {
  it('reads index records with their repository', () => {
    const [htop, jq] = parseApkDatabase(INDEX);
    expect(htop).toMatchObject({
      name: 'htop',
      version: '3.4.1-r0',
      size: 180000,
      installedSize: 450000,
      description: 'Interactive process viewer',
      url: 'https://htop.dev',
      license: 'GPL-2.0-only',
      buildTime: 1740000000,
      depends: ['ncurses-terminfo-base'],
      provides: ['cmd:htop=3.4.1-r0'],
      repository: 'v3.22.1-68-g1a2b3c4 [https://dl-cdn.alpinelinux.org/alpine/v3.22/main]',
    });
    expect(jq?.name).toBe('jq');
    expect(jq?.repository).toBe(htop?.repository);
  });

  it('counts files and finds commands in the installed database', () => {
    const [pkg] = parseApkDatabase(
      'P:busybox\nV:1.37.0-r20\nF:bin\nR:busybox\nZ:Q1x=\nR:sh\nF:etc\nR:motd\n',
    );
    expect(pkg?.files).toBe(3);
    expect(pkg?.commands).toEqual(['busybox', 'sh']);
    expect(pkg?.repository).toBe('');
  });

  it('finds the desktop apps a package installs', () => {
    const [pkg] = parseApkDatabase(
      'P:gnome-mines\nF:usr/bin\nR:gnome-mines\nF:usr/share/applications\n' +
        'R:org.gnome.Mines.desktop\nR:mimeinfo.cache\nF:usr/share/icons\nR:mines.desktop\n',
    );
    expect(pkg?.apps).toEqual(['org.gnome.Mines']);
    expect(pkg?.commands).toEqual(['gnome-mines']);
  });

  it('ignores malformed lines and nameless records', () => {
    expect(parseApkDatabase('garbage\nV:1\n\nP:ok\n')).toHaveLength(1);
  });
});

describe('packageDependencies', () => {
  it('keeps package names only', () => {
    expect(packageDependencies('musl>=1.2 so:libz.so.1 cmd:sh !foo /bin/sh bar~2 baz')).toEqual([
      'musl',
      'bar',
      'baz',
    ]);
  });
});

describe('parseWorld', () => {
  it('strips constraints and pins', () => {
    expect(parseWorld('busybox\nhtop>=3\nfoo@testing\n')).toEqual(['busybox', 'htop', 'foo']);
  });
});

describe('compareVersions', () => {
  it.each([
    ['1.2.10-r0', '1.2.9-r0', 1],
    ['1.2.9-r3', '1.2.9-r1', 1],
    ['1.0-r0', '1.0-r0', 0],
    ['1.0_rc1-r0', '1.0-r0', -1],
    ['2.0-r0', '10.0-r0', -1],
    ['1.0a-r0', '1.0b-r0', -1],
  ])('%s vs %s', (a, b, sign) => {
    expect(Math.sign(compareVersions(a, b))).toBe(sign);
  });
});
