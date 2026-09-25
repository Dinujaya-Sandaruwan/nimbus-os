import { describe, expect, it } from 'vitest';

import { base64ToBytes, bytesToBase64 } from './base64';
import { decodeEvent, encodeCommand } from './protocol';

describe('base64', () => {
  it('round-trips arbitrary bytes', () => {
    const bytes = new Uint8Array(70000).map((_, i) => (i * 31) & 0xff);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });

  it('treats "-" as an empty payload', () => {
    expect(base64ToBytes('-')).toEqual(new Uint8Array(0));
  });
});

describe('encodeCommand', () => {
  it('encodes a PTY request with a base64 working directory', () => {
    expect(
      encodeCommand({ kind: 'pty', id: 't1', cols: 80, rows: 24, user: 'user', cwd: '/home' }),
    ).toBe('pty t1 80 24 user L2hvbWU=');
  });

  it('uses "-" for empty payloads so every field is present', () => {
    expect(
      encodeCommand({ kind: 'pty', id: 't1', cols: 80, rows: 24, user: 'user', cwd: '' }),
    ).toBe('pty t1 80 24 user -');
  });

  it('encodes exec commands', () => {
    expect(
      encodeCommand({ kind: 'exec', id: 'x', user: 'root', cwd: '/', command: 'echo hi' }),
    ).toBe('exec x root Lw== ZWNobyBoaQ==');
  });

  it('rejects identifiers that would break the line format', () => {
    expect(() => encodeCommand({ kind: 'eof', id: 'a b' })).toThrow(/Invalid agent id/);
    expect(() => encodeCommand({ kind: 'eof', id: '' })).toThrow(/Invalid agent id/);
  });
});

describe('decodeEvent', () => {
  it('decodes ready lines', () => {
    expect(decodeEvent('ready 1 6.12.0')).toEqual({
      kind: 'ready',
      version: '1',
      kernel: '6.12.0',
    });
  });

  it('decodes output as bytes', () => {
    const event = decodeEvent('out t1 aGk=');
    expect(event).toMatchObject({ kind: 'out', id: 't1' });
    expect(event?.kind === 'out' && Array.from(event.data)).toEqual([104, 105]);
  });

  it('decodes exit codes', () => {
    expect(decodeEvent('exit t1 130')).toEqual({ kind: 'exit', id: 't1', code: 130 });
    expect(decodeEvent('exit t1 nope')).toBeNull();
  });

  it('ignores unknown lines', () => {
    expect(decodeEvent('garbage')).toBeNull();
    expect(decodeEvent('')).toBeNull();
  });
});
