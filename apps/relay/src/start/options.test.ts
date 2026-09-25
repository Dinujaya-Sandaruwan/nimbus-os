import type { NetworkInterfaceInfo } from 'node:os';

import { describe, expect, it } from 'vitest';

import { browserCommand } from './browser.js';
import { displayUrls, parseArgs } from './options.js';

describe('parseArgs', () => {
  it('has defaults for a plain start', () => {
    expect(parseArgs([])).toEqual({
      port: null,
      host: null,
      open: true,
      verbose: false,
      help: false,
    });
  });

  it('reads options with separate or inline values', () => {
    expect(parseArgs(['--port', '9000', '--no-open', '--verbose'])).toMatchObject({
      port: 9000,
      open: false,
      verbose: true,
    });
    expect(parseArgs(['--port=8081', '--host=0.0.0.0'])).toMatchObject({
      port: 8081,
      host: '0.0.0.0',
    });
    expect(parseArgs(['-h']).help).toBe(true);
  });

  it('rejects bad input with a clear message', () => {
    expect(() => parseArgs(['--port'])).toThrow('--port needs a value');
    expect(() => parseArgs(['--port', '70000'])).toThrow('Invalid port: 70000');
    expect(() => parseArgs(['--port', '12ab'])).toThrow('Invalid port: 12ab');
    expect(() => parseArgs(['--colour'])).toThrow('Unknown option: --colour');
  });
});

describe('displayUrls', () => {
  const lan = {
    lo: [{ address: '127.0.0.1', family: 'IPv4', internal: true }],
    en0: [
      { address: '192.168.1.20', family: 'IPv4', internal: false },
      { address: 'fe80::1', family: 'IPv6', internal: false },
    ],
  } as unknown as NodeJS.Dict<NetworkInterfaceInfo[]>;

  it('shows the loopback address for local use', () => {
    expect(displayUrls('127.0.0.1', 4747)).toEqual(['http://127.0.0.1:4747/']);
    expect(displayUrls('localhost', 4747)).toEqual(['http://127.0.0.1:4747/']);
    expect(displayUrls('::1', 4747)).toEqual(['http://[::1]:4747/']);
  });

  it('adds network addresses when listening everywhere', () => {
    expect(displayUrls('0.0.0.0', 80, lan)).toEqual([
      'http://127.0.0.1:80/',
      'http://192.168.1.20:80/',
    ]);
  });
});

describe('browserCommand', () => {
  it('uses each platform’s opener', () => {
    expect(browserCommand('http://x/', 'darwin')).toEqual(['open', ['http://x/']]);
    expect(browserCommand('http://x/', 'win32')).toEqual([
      'cmd',
      ['/c', 'start', '""', 'http://x/'],
    ]);
    expect(browserCommand('http://x/', 'linux')).toEqual(['xdg-open', ['http://x/']]);
  });
});
