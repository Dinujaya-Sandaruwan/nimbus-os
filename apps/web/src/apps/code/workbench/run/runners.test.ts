import { describe, expect, it } from 'vitest';

import { RUNNABLE, runLine, runnerFor } from './runners';

describe('runnerFor', () => {
  it('picks a runner by extension, whatever its case', () => {
    expect(runnerFor('/home/user/app.py')?.name).toBe('Python');
    expect(runnerFor('/home/user/Main.CPP')?.name).toBe('C++');
    expect(runnerFor('/home/user/index.ts')?.name).toBe('TypeScript');
  });

  it('has none for other files', () => {
    expect(runnerFor('/home/user/notes.md')).toBeUndefined();
    expect(runnerFor('/home/user/Makefile')).toBeUndefined();
    expect(runnerFor('/home/user/.py')).toBeUndefined();
    expect(runnerFor('/home/user/x.constructor')).toBeUndefined();
  });

  it('lists what it handles', () => {
    expect(RUNNABLE).toContain('js');
    expect(RUNNABLE).toContain('go');
  });
});

describe('runLine', () => {
  it('runs from the file’s folder', () => {
    const python = runnerFor('a.py')!;
    expect(runLine(python, '/home/user/My Code/app.py')).toBe(
      "cd '/home/user/My Code' && python3 app.py",
    );
  });

  it('compiles to a scratch file, then runs it', () => {
    expect(runLine(runnerFor('a.c')!, '/home/user/hello.c')).toBe(
      'cd /home/user && gcc hello.c -o /tmp/hello && /tmp/hello',
    );
  });

  it('installs what is missing first', () => {
    expect(runLine(runnerFor('a.c')!, '/src/a.c', ['gcc', 'musl-dev'])).toBe(
      'cd /src && sudo apk add gcc musl-dev && gcc a.c -o /tmp/a && /tmp/a',
    );
  });

  it('keeps names that look like options from being taken as them', () => {
    expect(runLine(runnerFor('a.js')!, '/-x.js')).toBe('cd / && node ./-x.js');
  });
});
