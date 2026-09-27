import { describe, expect, it } from 'vitest';

import { launchLine, quote, untilMarker } from './shell';

describe('quote', () => {
  it('leaves plain words alone', () => {
    expect(quote('/usr/bin/node')).toBe('/usr/bin/node');
    expect(quote('--flag=a,b')).toBe('--flag=a,b');
  });

  it('single-quotes anything else', () => {
    expect(quote('echo hi')).toBe("'echo hi'");
    expect(quote("it's")).toBe(`'it'\\''s'`);
    expect(quote('')).toBe("''");
  });
});

describe('launchLine', () => {
  it('keeps the login shell for the default shell', () => {
    expect(launchLine({})).toBeNull();
    expect(launchLine({ executable: '/bin/sh' })).toBeNull();
  });

  it('replaces the shell with the program, after the marker', () => {
    expect(launchLine({ executable: '/bin/sh', args: ['-c', 'npm test'] })).toBe(
      " printf '\\036\\036'; exec /bin/sh -c 'npm test'\n",
    );
  });

  it('exports the environment first', () => {
    expect(launchLine({ executable: 'node', args: 'app.js', env: { A: 'x y', B: null } })).toBe(
      " export A='x y'; printf '\\036\\036'; exec node app.js\n",
    );
  });
});

describe('untilMarker', () => {
  it('hides output up to the marker, across chunks', () => {
    const filter = untilMarker();
    expect(filter('welcome\r\n$ printf ')).toBe('');
    expect(filter("'\\036\\036'\r\n\x1e")).toBe('');
    expect(filter('\x1ehello')).toBe('hello');
    expect(filter(' world')).toBe(' world');
  });
});
