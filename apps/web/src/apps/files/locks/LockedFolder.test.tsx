import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { UnlockResult } from '@/system/locks';

const unlockFolder = vi.fn<(root: string, password: string) => Promise<UnlockResult>>();
const canUnlockFolders = vi.fn(() => true);
vi.mock('@/system/locks', () => ({ unlockFolder, canUnlockFolders }));

const { LockedFolder } = await import('./LockedFolder');

const ROOT = '/home/ana/Documents/CaissaChess';

function submit(password: string) {
  fireEvent.change(screen.getByLabelText('Password for CaissaChess'), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
}

describe('the password panel', () => {
  beforeEach(() => {
    unlockFolder.mockReset();
    canUnlockFolders.mockReturnValue(true);
  });
  afterEach(cleanup);

  it('says the folder is password protected', () => {
    render(<LockedFolder root={ROOT} />);
    expect(screen.getByRole('heading', { name: 'CaissaChess' })).toBeTruthy();
    expect(screen.getByText('This folder is password protected.')).toBeTruthy();
  });

  it('asks only once while checking, and shows that it is busy', async () => {
    let answer: (result: UnlockResult) => void = () => undefined;
    unlockFolder.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    render(<LockedFolder root={ROOT} />);
    submit('guess');
    const button = screen.getByRole('button', { name: 'Unlock' });
    expect(button.getAttribute('aria-busy')).toBe('true');
    fireEvent.submit(button.closest('form')!);
    expect(unlockFolder).toHaveBeenCalledTimes(1);
    expect(unlockFolder).toHaveBeenCalledWith(ROOT, 'guess');
    await act(async () => {
      answer('wrong');
      await Promise.resolve();
    });
  });

  it('clears a wrong password and says so', async () => {
    unlockFolder.mockResolvedValue('wrong');
    render(<LockedFolder root={ROOT} />);
    submit('guess');
    expect(await screen.findByText('That password isn’t right. Try again.')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Password for CaissaChess').value).toBe('');
  });

  it('drops the last complaint as soon as the next try starts', async () => {
    unlockFolder.mockResolvedValueOnce('wrong');
    render(<LockedFolder root={ROOT} />);
    submit('guess');
    const complaint = 'That password isn’t right. Try again.';
    expect(await screen.findByText(complaint)).toBeTruthy();
    let answer: (result: UnlockResult) => void = () => undefined;
    unlockFolder.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    submit('another');
    expect(screen.queryByText(complaint)).toBeNull();
    await act(async () => {
      answer('wrong');
      await Promise.resolve();
    });
    expect(screen.getByText(complaint)).toBeTruthy();
  });

  it('explains when no password has been set, rather than ask for one', () => {
    canUnlockFolders.mockReturnValue(false);
    render(<LockedFolder root={ROOT} />);
    expect(screen.queryByRole('button', { name: 'Unlock' })).toBeNull();
    expect(screen.getByText('PEPOL_LOCKED_FOLDERS_PASSWORD')).toBeTruthy();
  });
});
