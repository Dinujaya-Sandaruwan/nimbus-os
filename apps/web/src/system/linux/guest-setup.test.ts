import { describe, expect, it, vi } from 'vitest';

vi.mock('../vm/machine', () => ({ machine: {} }));

import { OWNER, renameAccountScript, SHELL_FILES, shellFilesStamp } from './guest-setup';

describe('the shell files', () => {
  it('includes the prompt, greeting and messages from the image', () => {
    const text = (end: string) => SHELL_FILES.find((file) => file.path.endsWith(end))?.text;
    expect(text('profile.d/nimbus.sh')).toContain('PS1=');
    expect(text('nimbus/welcome')).toContain('Welcome back');
    expect(text('nimbus/command-help')).toContain('command not found');
  });

  it('makes the programs runnable', () => {
    const mode = (end: string) => SHELL_FILES.find((file) => file.path.endsWith(end))?.mode;
    expect(mode('nimbus/welcome')).toBe('755');
    expect(mode('nimbus/command-help')).toBe('755');
  });

  it('writes a machine again only when a file changes', () => {
    const file = { path: '/a', mode: '644', text: 'one' };
    expect(shellFilesStamp([file])).toBe(shellFilesStamp([{ ...file }]));
    expect(shellFilesStamp([file])).not.toBe(shellFilesStamp([{ ...file, text: 'two' }]));
    expect(shellFilesStamp([file])).not.toBe(shellFilesStamp([{ ...file, mode: '755' }]));
  });
});

describe('renaming the account', () => {
  it('stops at once on a machine already renamed', () => {
    expect(renameAccountScript().split('\n')[0]).toBe(
      `grep -q '^${OWNER.name}:' /etc/passwd && exit 0`,
    );
  });

  it('leaves a link for paths apps have saved', () => {
    expect(renameAccountScript()).toContain(`ln -s ${OWNER.name} /home/user`);
  });
});
