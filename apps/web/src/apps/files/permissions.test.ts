import { describe, expect, it } from 'vitest';

import { modeString } from './permissions';

describe('modeString', () => {
  it('renders Unix permissions', () => {
    expect(modeString(0o040755)).toBe('drwxr-xr-x');
    expect(modeString(0o100644)).toBe('-rw-r--r--');
    expect(modeString(0o120777)).toBe('lrwxrwxrwx');
  });
});
