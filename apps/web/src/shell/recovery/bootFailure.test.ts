import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearReloadFlag,
  dismissPreboot,
  reloadOnce,
  showBootFailure,
  withoutRoomUrl,
} from './bootFailure';

beforeEach(() => {
  sessionStorage.clear();
  document.body.innerHTML = '';
});

afterEach(() => vi.restoreAllMocks());

describe('reloadOnce', () => {
  it('reloads the first time and not again', () => {
    const reload = vi.fn();
    expect(reloadOnce(reload)).toBe(true);
    expect(reloadOnce(reload)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('may reload again once Nimbus has reached the screen', () => {
    const reload = vi.fn();
    reloadOnce(reload);
    clearReloadFlag();
    expect(reloadOnce(reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('never reloads when storage is blocked, as it could not stop itself', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const reload = vi.fn();
    expect(reloadOnce(reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('withoutRoomUrl', () => {
  it('asks for the desktop and keeps what else the address held', () => {
    expect(withoutRoomUrl({ pathname: '/', search: '' })).toBe('/?skip-intro=');
    expect(withoutRoomUrl({ pathname: '/os/', search: '?time=day' })).toBe(
      '/os/?time=day&skip-intro=',
    );
  });
});

describe('showBootFailure', () => {
  it('replaces the splash with the message and ways on', () => {
    document.body.innerHTML = '<div id="preboot"></div>';
    showBootFailure({ title: 'Stuck', message: 'It broke', detail: 'import failed' });
    expect(document.getElementById('preboot')).toBeNull();
    const panel = document.getElementById('boot-failure');
    expect(panel?.getAttribute('role')).toBe('alert');
    expect(panel?.textContent).toContain('It broke');
    expect(panel?.querySelector('pre')?.textContent).toBe('import failed');
    expect([...(panel?.querySelectorAll('button') ?? [])].map((b) => b.textContent)).toEqual([
      'Skip the 3D room',
      'Reload',
    ]);
  });

  it("doesn't offer to skip the room when it is already skipped", () => {
    window.history.replaceState(null, '', '/?skip-intro');
    showBootFailure({ title: 'Stuck', message: 'It broke' });
    window.history.replaceState(null, '', '/');
    const buttons = document.querySelectorAll('#boot-failure button');
    expect([...buttons].map((b) => b.textContent)).toEqual(['Reload']);
  });

  it('shows one panel at a time and can be taken down', () => {
    showBootFailure({ title: 'One', message: 'first' });
    const hide = showBootFailure({ title: 'Two', message: 'second' });
    expect(document.querySelectorAll('#boot-failure')).toHaveLength(1);
    hide();
    expect(document.getElementById('boot-failure')).toBeNull();
  });
});

describe('dismissPreboot', () => {
  it('does nothing if the splash has gone', () => {
    expect(() => dismissPreboot()).not.toThrow();
  });
});
