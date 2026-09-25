import { describe, expect, it } from 'vitest';

import { checkDestination, isPrivateAddress } from './policy.js';

describe('isPrivateAddress', () => {
  it.each([
    '10.1.2.3',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.86.1',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '255.255.255.255',
    '::1',
    '::',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    '::ffff:127.0.0.1',
  ])('treats %s as private', (ip) => {
    expect(isPrivateAddress(ip)).toBe(true);
  });

  it.each([
    '1.1.1.1',
    '151.101.2.132',
    '172.32.0.1',
    '192.169.0.1',
    '2606:4700::1111',
    '::ffff:8.8.8.8',
  ])('treats %s as public', (ip) => {
    expect(isPrivateAddress(ip)).toBe(false);
  });
});

describe('checkDestination', () => {
  const policy = { allowPrivate: false, blockedPorts: [25] };

  it('allows public addresses', () => {
    expect(checkDestination('1.1.1.1', 443, policy)).toEqual({ allowed: true });
  });

  it('refuses private addresses unless allowed', () => {
    expect(checkDestination('127.0.0.1', 80, policy).allowed).toBe(false);
    expect(checkDestination('127.0.0.1', 80, { ...policy, allowPrivate: true }).allowed).toBe(true);
  });

  it('refuses blocked ports and port 0', () => {
    expect(checkDestination('1.1.1.1', 25, policy)).toEqual({
      allowed: false,
      reason: 'port 25 is blocked',
    });
    expect(checkDestination('1.1.1.1', 0, policy).allowed).toBe(false);
  });
});
