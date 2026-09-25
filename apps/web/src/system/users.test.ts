import { describe, expect, it, vi } from 'vitest';

vi.mock('./vm/machine', () => ({ machine: {} }));
const { isValidFullName, isValidUserName, parseAccount } = await import('./users');

describe('users', () => {
  it('parses passwd entries and password state', () => {
    expect(
      parseAccount('user:x:1000:1000:Nimbus User,,,:/home/user:/bin/ash', '', '1000 10'),
    ).toEqual({
      name: 'user',
      fullName: 'Nimbus User',
      uid: 1000,
      gid: 1000,
      groups: [1000, 10],
      home: '/home/user',
      shell: '/bin/ash',
      hasPassword: false,
    });
    expect(parseAccount('ada:x:1001:1001::/home/ada:/bin/sh', '$6$salt$hash')?.hasPassword).toBe(
      true,
    );
    expect(parseAccount('ada:x:1001:1001::/home/ada:/bin/sh', '!')?.hasPassword).toBe(false);
    expect(parseAccount('ada:x:1001:1001::/home/ada:/bin/sh', '')?.fullName).toBe('ada');
  });

  it('only accepts safe user names', () => {
    expect(isValidUserName('user')).toBe(true);
    expect(isValidUserName('a b')).toBe(false);
  });

  it('validates full names', () => {
    expect(isValidFullName('Ada Lovelace')).toBe(true);
    expect(isValidFullName('Zoë O’Brien-Smith')).toBe(true);
    expect(isValidFullName('   ')).toBe(false);
    expect(isValidFullName('a:b')).toBe(false);
    expect(isValidFullName('a,b')).toBe(false);
    expect(isValidFullName('a\\b')).toBe(false);
    expect(isValidFullName('x'.repeat(65))).toBe(false);
    expect(isValidUserName('x;rm')).toBe(false);
    expect(isValidUserName('Root')).toBe(false);
  });
});
