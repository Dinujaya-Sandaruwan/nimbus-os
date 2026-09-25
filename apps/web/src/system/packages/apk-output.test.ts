import { describe, expect, it } from 'vitest';

import { explainApkError, lineSplitter, parseApkLine } from './apk-output';

describe('parseApkLine', () => {
  it('reads installation steps', () => {
    expect(parseApkLine('(2/3) Installing nimbus-hello (1.0.0-r0)')).toEqual({
      kind: 'step',
      index: 2,
      total: 3,
      action: 'Installing',
      name: 'nimbus-hello',
      version: '1.0.0-r0',
    });
    expect(parseApkLine('(1/1) Purging htop (3.4.1-r0)')).toMatchObject({ action: 'Purging' });
  });

  it('reads byte progress', () => {
    expect(parseApkLine('262144/6291659')).toEqual({
      kind: 'progress',
      done: 262144,
      total: 6291659,
    });
  });

  it('reads errors and other messages', () => {
    expect(parseApkLine('ERROR: unable to select packages:')).toEqual({
      kind: 'error',
      message: 'unable to select packages:',
    });
    expect(parseApkLine('OK: 12 MiB in 19 packages')).toEqual({
      kind: 'info',
      message: 'OK: 12 MiB in 19 packages',
    });
    expect(parseApkLine('   ')).toBeNull();
  });
});

describe('lineSplitter', () => {
  it('joins lines split across chunks', () => {
    const lines: string[] = [];
    const splitter = lineSplitter((line) => lines.push(line));
    const encoder = new TextEncoder();
    splitter.push(encoder.encode('12/3'));
    splitter.push(encoder.encode('4\n(1/2) Inst'));
    splitter.push(encoder.encode('alling a\r\nlast'));
    splitter.flush();
    expect(lines).toEqual(['12/34', '(1/2) Installing a', 'last']);
  });
});

describe('explainApkError', () => {
  it('explains network and availability problems', () => {
    expect(explainApkError('temporary error (try again later)')).toMatch(/network/);
    expect(explainApkError('unable to select packages')).toMatch(/not available/);
    expect(explainApkError('something odd')).toBe('something odd');
  });

  it('names the repository that could not be reached', () => {
    expect(
      explainApkError(
        'WARNING: updating and opening https://dl-cdn.alpinelinux.org/alpine/v3.22/main: Permission denied',
      ),
    ).toBe('Couldn’t reach dl-cdn.alpinelinux.org (Permission denied).');
    expect(
      explainApkError(
        'WARNING: updating and opening https://dl-cdn.alpinelinux.org/alpine/v3.22/main: temporary error (try again later)',
      ),
    ).toBe('Couldn’t reach dl-cdn.alpinelinux.org. Check the network connection and try again.');
  });
});
