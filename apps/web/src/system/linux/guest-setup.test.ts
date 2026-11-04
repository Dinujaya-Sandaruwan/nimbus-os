import { describe, expect, it, vi } from 'vitest';

const { exec, call } = vi.hoisted(() => ({ exec: vi.fn(), call: vi.fn() }));

vi.mock('../vm/machine', () => ({ machine: { agent: { exec }, call } }));

import {
  addDeployedFiles,
  OWNER,
  renameAccountScript,
  renameHostScript,
  renameMotdScript,
  renameSamplesScript,
  retitleWelcomeScript,
  SHELL_FILES,
  shellFilesStamp,
} from './guest-setup';
import type { UserAccount } from '../users';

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

describe('renaming the machine', () => {
  it('only touches a machine still using the old name', () => {
    expect(renameHostScript().split('\n')[0]).toBe(
      '[ "$(cat /etc/hostname 2>/dev/null)" = nimbus ] || exit 0',
    );
  });

  it('changes the name now, and for the next start', () => {
    const script = renameHostScript();
    expect(script).toContain('echo pepol > /etc/hostname');
    expect(script).toContain("sed -i 's/ nimbus$/ pepol/' /etc/hosts");
    expect(script).toContain('hostname pepol');
  });

  it('retitles the welcome note only if its title is still the original', () => {
    const [check, edit] = retitleWelcomeScript('/home/ana').split('\n');
    expect(check).toBe(
      '[ "$(head -n 1 /home/ana/Documents/Welcome.md 2>/dev/null)" = \'# Welcome to Nimbus OS\' ] || exit 0',
    );
    expect(edit).toBe("sed -i '1s/Nimbus OS/Pepol OS/' /home/ana/Documents/Welcome.md");
  });
});

describe('the login message', () => {
  it('renames the system only where the line still starts with the old name', () => {
    expect(renameMotdScript()).toBe(
      "sed -i 's/Welcome to Nimbus OS/Welcome to Pepol OS/' /etc/motd 2>/dev/null || exit 0",
    );
  });
});

describe('moving the sample songs', () => {
  it('moves the folder only when the new name is free', () => {
    expect(renameSamplesScript('/home/ana')).toBe(
      "[ -d '/home/ana/Music/Nimbus Sessions' ] && [ ! -e '/home/ana/Music/Pepol Sessions' ] && mv '/home/ana/Music/Nimbus Sessions' '/home/ana/Music/Pepol Sessions' || exit 0",
    );
  });
});

describe('adding what the deployment has', () => {
  const account = { home: '/home/ana' } as UserAccount;

  /** A machine whose stamps hold these versions, and which notes what's written to them. */
  const setUp = (stamps: Record<string, string> = {}) => {
    const written: Record<string, string> = {};
    exec.mockReset();
    call.mockReset();
    exec.mockImplementation((command: string, options?: { stdin?: string }) => {
      const stamp = command.split(' ').at(-1) ?? '';
      const read = command.split(' ')[1] ?? '';
      if (options?.stdin) written[stamp] = options.stdin;
      return Promise.resolve({ stdout: stamps[read] ?? '' });
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    return written;
  };

  it('stamps the books apart from the projects', async () => {
    const written = setUp({ '/etc/nimbus/books': 'oldbooks\n' });
    call.mockImplementation((step: string) =>
      Promise.resolve(step === 'installBooks' ? 'newbooks' : null),
    );
    await addDeployedFiles(account);
    expect(call).toHaveBeenCalledWith('installBooks', 'oldbooks', '/home/ana');
    expect(written).toEqual({ '/etc/nimbus/books': 'newbooks\n' });
  });

  it('writes no stamp on a deployment without books', async () => {
    const written = setUp();
    call.mockResolvedValue(null);
    await addDeployedFiles(account);
    expect(call).toHaveBeenCalledWith('installBooks', '', '/home/ana');
    expect(written).toEqual({});
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('stamps the documents apart from the books', async () => {
    const written = setUp({ '/etc/nimbus/documents': 'old\n' });
    call.mockImplementation((step: string) =>
      Promise.resolve(step === 'installDocuments' ? 'new' : null),
    );
    await addDeployedFiles(account);
    expect(call).toHaveBeenCalledWith('installDocuments', 'old', '/home/ana');
    expect(written).toEqual({ '/etc/nimbus/documents': 'new\n' });
  });

  it('stamps the films apart from the documents', async () => {
    const written = setUp({ '/etc/nimbus/videos': 'old\n' });
    call.mockImplementation((step: string) =>
      Promise.resolve(step === 'installVideos' ? 'new' : null),
    );
    await addDeployedFiles(account);
    expect(call).toHaveBeenCalledWith('installVideos', 'old', '/home/ana');
    expect(written).toEqual({ '/etc/nimbus/videos': 'new\n' });
  });

  it('stamps the music apart from the films', async () => {
    const written = setUp({ '/etc/nimbus/music': 'old\n' });
    call.mockImplementation((step: string) =>
      Promise.resolve(step === 'installMusic' ? 'new' : null),
    );
    await addDeployedFiles(account);
    expect(call).toHaveBeenCalledWith('installMusic', 'old', '/home/ana');
    expect(written).toEqual({ '/etc/nimbus/music': 'new\n' });
  });

  it('still adds the documents when the books fail', async () => {
    const written = setUp({});
    call.mockImplementation((step: string) =>
      step === 'installBooks'
        ? Promise.reject(new Error('no books'))
        : Promise.resolve(step === 'installDocuments' ? 'new' : null),
    );
    await addDeployedFiles(account);
    expect(written).toEqual({ '/etc/nimbus/documents': 'new\n' });
  });

  it('still adds the books when the projects fail', async () => {
    const written = setUp();
    call.mockImplementation((step: string) =>
      step === 'installBooks'
        ? Promise.resolve('newbooks')
        : Promise.reject(new Error('no projects')),
    );
    await addDeployedFiles(account);
    expect(written).toEqual({ '/etc/nimbus/books': 'newbooks\n' });
  });
});
