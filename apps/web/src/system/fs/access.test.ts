import { describe, expect, it } from 'vitest';

import { canRead, canWrite } from './access';

const user = { uid: 1000, gids: [1000, 10] };

describe('file access', () => {
  it('uses the owner bits for the owner', () => {
    expect(canWrite({ mode: 0o100644, uid: 1000, gid: 1000 }, user)).toBe(true);
    expect(canWrite({ mode: 0o100444, uid: 1000, gid: 1000 }, user)).toBe(false);
  });

  it('uses the group bits for group members', () => {
    expect(canWrite({ mode: 0o100664, uid: 0, gid: 10 }, user)).toBe(true);
    expect(canWrite({ mode: 0o100644, uid: 0, gid: 10 }, user)).toBe(false);
  });

  it('uses the other bits for everyone else', () => {
    expect(canRead({ mode: 0o100644, uid: 0, gid: 0 }, user)).toBe(true);
    expect(canWrite({ mode: 0o100644, uid: 0, gid: 0 }, user)).toBe(false);
    expect(canRead({ mode: 0o100600, uid: 0, gid: 0 }, user)).toBe(false);
  });

  it('lets root do anything', () => {
    expect(canWrite({ mode: 0o100000, uid: 5, gid: 5 }, { uid: 0, gids: [0] })).toBe(true);
  });
});
